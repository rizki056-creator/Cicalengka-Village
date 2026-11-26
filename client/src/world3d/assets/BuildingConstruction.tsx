import React from 'react';
import * as THREE from 'three';
import type { ConstructionPhase, GraphicsQuality } from '../../types/game';
import { AssetModelLoader } from './AssetModelLoader';
import { getCustomColorMaterial, getPaletteMaterial, getWindowMaterial } from './paletteMaterials';

// Ref: /assets/aistudio/Isometric_House_Construction_Progression_88492ee6.png

interface BuildingConstructionProps {
  phase: ConstructionPhase;
  width: number;
  depth: number;
  wallColor?: string;
  quality: GraphicsQuality;
  isNight: boolean;
  scale?: number;
  enableLod?: boolean;
  playerPosRef?: React.MutableRefObject<THREE.Vector3>;
  worldPosition?: [number, number, number];
}

/**
 * Fase Konstruksi Rumah 4 Tahap Low-Poly (Batch 3).
 * Mengikuti referensi Isometric_House_Construction_Progression:
 * 1) pondasi: sloof beton bertangga, 6 kolom pilar abu bertulangan 4 batang besi menonjol, tumpukan bata/batako, kayu, & pasir.
 * 2) dinding: kolom beton + dinding bata oranye terekspos berbukaan pintu & jendela + sekat ruang dalam.
 * 3) atap: dinding bata lengkap + balok ring-balk beton + rangka kuda-kuda segitiga lengkap & perancah kayu 2 tingkat berpalang silang.
 * 4) finishing/selesai: dinding acian cat warna blueprint, kusen pintu-jendela 4 kotak, kolom teras, atap genteng terakota penuh.
 */
export const BuildingConstruction: React.FC<BuildingConstructionProps> = ({
  phase,
  width,
  depth,
  wallColor = '#F5EBD8',
  quality,
  isNight,
  scale = 1,
  enableLod = false,
  playerPosRef,
  worldPosition,
}) => {
  const shadows = quality !== 'low';

  const earthMat = getPaletteMaterial('earth_yard');
  const concreteMat = getPaletteMaterial('concrete_grey');
  const plinthMat = getPaletteMaterial('wall_plinth_grey');
  const brickMat = getPaletteMaterial('brick_orange');
  const woodMat = getPaletteMaterial('wood_warm');
  const woodDarkMat = getPaletteMaterial('wood_dark');
  const bambooMat = getPaletteMaterial('bamboo_light');
  const steelMat = getPaletteMaterial('rail_steel');
  const roofMat = getPaletteMaterial('roof_terracotta');
  const roofDarkMat = getPaletteMaterial('roof_terracotta_dark');
  const plasterMat = getCustomColorMaterial(wallColor);
  const potMat = getPaletteMaterial('earth_clay');
  const bushMat = getPaletteMaterial('foliage_bright', { flatShading: true });
  const windowMat = getWindowMaterial(isNight);

  const w = Math.max(4.8, width);
  const d = Math.max(4.8, depth);
  const hw = w / 2;
  const hd = d / 2;
  const isFinished = phase === 'finishing' || phase === 'selesai';

  const columnPoints: Array<[number, number]> = [
    [-hw + 0.18, -hd + 0.18],
    [0, -hd + 0.18],
    [hw - 0.18, -hd + 0.18],
    [-hw + 0.18, hd - 0.18],
    [0, hd - 0.18],
    [hw - 0.18, hd - 0.18],
  ];

  const wallHeight = phase === 'dinding' ? 1.95 : 2.85;

  return (
    <group scale={scale}>
      <AssetModelLoader
        assetId="building_construction"
        quality={quality}
        castShadow={shadows}
        overrideFootprint={{ width: w + 1.2, depth: d + 1.2, height: 4.8 }}
        enableLod={enableLod}
        playerPosRef={playerPosRef}
        worldPosition={worldPosition}
      >
        {/* Tanah Lokasi Proyek & Pondasi Beton Bertangga */}
        <mesh position={[0, 0.04, 0]} material={earthMat} receiveShadow>
          <boxGeometry args={[w + 1.2, 0.08, d + 1.2]} />
        </mesh>
        <mesh position={[0, 0.22, 0]} material={concreteMat} receiveShadow>
          <boxGeometry args={[w + 0.35, 0.36, d + 0.35]} />
        </mesh>
        <mesh position={[0, 0.16, hd + 0.34]} material={concreteMat} receiveShadow>
          <boxGeometry args={[1.8, 0.24, 0.45]} />
        </mesh>

        {/* FASE 1: PONDASI & SLOOF BETON + 6 KOLOM COR BERTULANGAN 4 BATANG BESI */}
        {phase === 'pondasi' && (
          <>
            <mesh position={[0, 0.5, -hd + 0.2]} material={plinthMat}>
              <boxGeometry args={[w, 0.36, 0.32]} />
            </mesh>
            <mesh position={[0, 0.5, hd - 0.2]} material={plinthMat}>
              <boxGeometry args={[w, 0.36, 0.32]} />
            </mesh>
            <mesh position={[-hw + 0.2, 0.5, 0]} material={plinthMat}>
              <boxGeometry args={[0.32, 0.36, d]} />
            </mesh>
            <mesh position={[hw - 0.2, 0.5, 0]} material={plinthMat}>
              <boxGeometry args={[0.32, 0.36, d]} />
            </mesh>
            <mesh position={[0, 0.48, 0]} material={plinthMat}>
              <boxGeometry args={[w - 0.4, 0.3, 0.24]} />
            </mesh>
            {columnPoints.map(([cx, cz], idx) => (
              <group key={idx} position={[cx, 0.4, cz]}>
                <mesh position={[0, 0.65, 0]} material={concreteMat} castShadow={shadows}>
                  <boxGeometry args={[0.32, 1.3, 0.32]} />
                </mesh>
                {[
                  [-0.08, -0.08],
                  [0.08, -0.08],
                  [-0.08, 0.08],
                  [0.08, 0.08],
                ].map(([rx, rz], rIdx) => (
                  <mesh key={rIdx} position={[rx, 1.5, rz]} material={steelMat}>
                    <cylinderGeometry args={[0.018, 0.018, 0.5, 5]} />
                  </mesh>
                ))}
              </group>
            ))}
          </>
        )}

        {/* FASE 2 & 3: KOLOM BETON + DINDING BATA BERBUKAAN JENDELA/PINTU + RING-BALK & KUDA-KUDA ATAP */}
        {(phase === 'dinding' || phase === 'atap') && (
          <>
            {columnPoints.map(([cx, cz], idx) => (
              <mesh
                key={idx}
                position={[cx, 0.4 + wallHeight / 2, cz]}
                material={concreteMat}
                castShadow={shadows}
              >
                <boxGeometry args={[0.34, wallHeight, 0.34]} />
              </mesh>
            ))}

            {/* Dinding Belakang Bata Merah */}
            <mesh
              position={[0, 0.4 + wallHeight / 2, -hd + 0.2]}
              material={brickMat}
              castShadow={shadows}
              receiveShadow
            >
              <boxGeometry args={[w - 0.45, wallHeight, 0.26]} />
            </mesh>

            {/* Dinding Samping Kiri & Kanan dengan Bukaan Jendela di Tengah */}
            {[-hw + 0.2, hw - 0.2].map((sx, idx) => (
              <group key={idx} position={[sx, 0.4, 0]}>
                <mesh position={[0, 0.45, 0]} material={brickMat} castShadow={shadows} receiveShadow>
                  <boxGeometry args={[0.26, 0.9, d - 0.45]} />
                </mesh>
                <mesh
                  position={[0, 0.9 + (wallHeight - 0.9) / 2, -hd * 0.52]}
                  material={brickMat}
                  castShadow={shadows}
                >
                  <boxGeometry args={[0.26, wallHeight - 0.9, d * 0.28]} />
                </mesh>
                <mesh
                  position={[0, 0.9 + (wallHeight - 0.9) / 2, hd * 0.52]}
                  material={brickMat}
                  castShadow={shadows}
                >
                  <boxGeometry args={[0.26, wallHeight - 0.9, d * 0.28]} />
                </mesh>
                {phase === 'atap' && (
                  <mesh position={[0, 2.52, 0]} material={brickMat}>
                    <boxGeometry args={[0.26, 0.65, d - 0.45]} />
                  </mesh>
                )}
              </group>
            ))}

            {/* Dinding Sekat Dalam Bata */}
            <mesh position={[0, 0.4 + (wallHeight - 0.2) / 2, -0.3]} material={brickMat}>
              <boxGeometry args={[w - 0.8, wallHeight - 0.2, 0.22]} />
            </mesh>

            {/* Dinding Depan Kiri & Kanan (Bukaan Pintu Tengah & Jendela Samping) */}
            <mesh position={[-hw * 0.56, 0.82, hd - 0.2]} material={brickMat} castShadow={shadows}>
              <boxGeometry args={[w * 0.34, 0.85, 0.26]} />
            </mesh>
            <mesh position={[hw * 0.56, 0.82, hd - 0.2]} material={brickMat} castShadow={shadows}>
              <boxGeometry args={[w * 0.34, 0.85, 0.26]} />
            </mesh>
            <mesh position={[-hw * 0.84, 1.72, hd - 0.2]} material={brickMat}>
              <boxGeometry args={[0.38, 1.15, 0.26]} />
            </mesh>
            <mesh position={[hw * 0.84, 1.72, hd - 0.2]} material={brickMat}>
              <boxGeometry args={[0.38, 1.15, 0.26]} />
            </mesh>
            <mesh position={[-0.78, 1.72, hd - 0.2]} material={brickMat}>
              <boxGeometry args={[0.42, 1.15, 0.26]} />
            </mesh>
            <mesh position={[0.78, 1.72, hd - 0.2]} material={brickMat}>
              <boxGeometry args={[0.42, 1.15, 0.26]} />
            </mesh>

            {phase === 'atap' && (
              <>
                <mesh position={[0, 2.86, hd - 0.2]} material={brickMat}>
                  <boxGeometry args={[w - 0.4, 0.58, 0.26]} />
                </mesh>
                {/* Ring-Balk Beton Atas */}
                <mesh position={[0, 3.22, -hd + 0.2]} material={concreteMat}>
                  <boxGeometry args={[w, 0.18, 0.3]} />
                </mesh>
                <mesh position={[0, 3.22, hd - 0.2]} material={concreteMat}>
                  <boxGeometry args={[w, 0.18, 0.3]} />
                </mesh>
                <mesh position={[-hw + 0.2, 3.22, 0]} material={concreteMat}>
                  <boxGeometry args={[0.3, 0.18, d]} />
                </mesh>
                <mesh position={[hw - 0.2, 3.22, 0]} material={concreteMat}>
                  <boxGeometry args={[0.3, 0.18, d]} />
                </mesh>

                {/* Rangka Kuda-Kuda Segitiga Kayu Lengkap + Gording + Nok */}
                <mesh position={[0, 3.38, -hd]} material={woodMat}>
                  <boxGeometry args={[w + 0.55, 0.14, 0.16]} />
                </mesh>
                <mesh position={[0, 3.38, hd]} material={woodMat}>
                  <boxGeometry args={[w + 0.55, 0.14, 0.16]} />
                </mesh>
                <mesh position={[0, 3.84, -hd * 0.5]} material={woodMat}>
                  <boxGeometry args={[w + 0.55, 0.12, 0.14]} />
                </mesh>
                <mesh position={[0, 3.84, hd * 0.5]} material={woodMat}>
                  <boxGeometry args={[w + 0.55, 0.12, 0.14]} />
                </mesh>
                <mesh position={[0, 4.32, 0]} material={woodMat} castShadow={shadows}>
                  <boxGeometry args={[w + 0.55, 0.18, 0.18]} />
                </mesh>
                {[-hw + 0.2, -hw * 0.45, 0, hw * 0.45, hw - 0.2].map((rx, idx) => (
                  <group key={idx} position={[rx, 3.82, 0]}>
                    <mesh position={[0, 0, -hd * 0.52]} rotation={[0.52, 0, 0]} material={woodMat} castShadow={shadows}>
                      <boxGeometry args={[0.13, 0.13, d * 0.62]} />
                    </mesh>
                    <mesh position={[0, 0, hd * 0.52]} rotation={[-0.52, 0, 0]} material={woodMat} castShadow={shadows}>
                      <boxGeometry args={[0.13, 0.13, d * 0.62]} />
                    </mesh>
                    <mesh position={[0, -0.46, 0]} material={woodMat}>
                      <boxGeometry args={[0.12, 0.12, d + 0.18]} />
                    </mesh>
                    <mesh position={[0, -0.02, 0]} material={woodMat}>
                      <boxGeometry args={[0.11, 0.92, 0.11]} />
                    </mesh>
                  </group>
                ))}
              </>
            )}
          </>
        )}

        {/* FASE 4 (FINISHING & SELESAI): DINDING ACIAN CAT + KUSEN JENDELA 4 KOTAK + ATAP GENTENG */}
        {isFinished && (
          <>
            <mesh position={[0, 0.48, 0]} material={plinthMat} receiveShadow>
              <boxGeometry args={[w + 0.12, 0.34, d + 0.12]} />
            </mesh>
            <mesh position={[0, 1.82, 0]} material={plasterMat} castShadow={shadows} receiveShadow>
              <boxGeometry args={[w, 2.72, d]} />
            </mesh>
            {[-0.95, 0.95].map((px, idx) => (
              <mesh key={idx} position={[px, 1.65, hd + 0.28]} material={plasterMat}>
                <boxGeometry args={[0.24, 2.6, 0.24]} />
              </mesh>
            ))}
            <group position={[0, 1.38, hd + 0.05]}>
              <mesh material={woodDarkMat}>
                <boxGeometry args={[1.02, 2.05, 0.1]} />
              </mesh>
              <mesh position={[0, 0, 0.04]} material={woodMat}>
                <boxGeometry args={[0.84, 1.88, 0.06]} />
              </mesh>
            </group>
            {[-hw * 0.56, hw * 0.56].map((wx, idx) => (
              <group key={idx} position={[wx, 1.85, hd + 0.05]}>
                <mesh material={woodDarkMat}>
                  <boxGeometry args={[1.25, 1.15, 0.1]} />
                </mesh>
                <mesh position={[0, 0, 0.04]} material={windowMat}>
                  <boxGeometry args={[0.98, 0.9, 0.06]} />
                </mesh>
                <mesh position={[0, 0, 0.08]} material={woodDarkMat}>
                  <boxGeometry args={[0.06, 0.92, 0.04]} />
                </mesh>
                <mesh position={[0, 0, 0.08]} material={woodDarkMat}>
                  <boxGeometry args={[1.0, 0.06, 0.04]} />
                </mesh>
              </group>
            ))}
            {[-hw - 0.04, hw + 0.04].map((sx, idx) => (
              <mesh key={idx} position={[sx, 1.85, 0]} material={windowMat}>
                <boxGeometry args={[0.08, 0.92, 1.15]} />
              </mesh>
            ))}
            {/* Atap Limasan Genteng Terakota Penuh */}
            <mesh position={[0, 3.3, 0]} material={roofDarkMat}>
              <boxGeometry args={[w + 0.78, 0.22, d + 0.85]} />
            </mesh>
            <mesh
              position={[0, 4.02, 0]}
              rotation={[0, Math.PI / 4, 0]}
              material={roofMat}
              castShadow={shadows}
            >
              <coneGeometry args={[Math.max(w, d) * 0.76, 1.5, 4]} />
            </mesh>
            <mesh position={[0, 4.74, 0]} material={roofDarkMat}>
              <boxGeometry args={[0.4, 0.14, 0.4]} />
            </mesh>
          </>
        )}

        {/* PERANCAH KAYU 2 TINGKAT BERPALANG SILANG (Fase Dinding, Atap, Finishing) */}
        {(phase === 'dinding' || phase === 'atap' || phase === 'finishing') && (
          <>
            {[
              [-hw - 0.34, hd + 0.34],
              [0, hd + 0.34],
              [hw + 0.34, hd + 0.34],
              [hw + 0.34, 0],
              [hw + 0.34, -hd - 0.34],
            ].map(([sx, sz], idx) => (
              <mesh key={idx} position={[sx, 1.75, sz]} material={bambooMat}>
                <cylinderGeometry args={[0.055, 0.065, 3.5, 5]} />
              </mesh>
            ))}
            {/* Papan Pijak Tingkat 1 & 2 */}
            <mesh position={[0, 1.35, hd + 0.34]} material={woodMat}>
              <boxGeometry args={[w + 0.8, 0.08, 0.26]} />
            </mesh>
            <mesh position={[0, 2.35, hd + 0.34]} material={woodMat}>
              <boxGeometry args={[w + 0.8, 0.08, 0.26]} />
            </mesh>
            <mesh position={[hw + 0.34, 2.15, 0]} material={woodMat}>
              <boxGeometry args={[0.26, 0.08, d + 0.8]} />
            </mesh>
            {/* Palang Penguat Diagonal */}
            <mesh position={[-hw * 0.5, 1.85, hd + 0.34]} rotation={[0, 0, 0.52]} material={bambooMat}>
              <boxGeometry args={[0.05, 1.6, 0.05]} />
            </mesh>
            <mesh position={[hw + 0.34, 1.75, 0]} rotation={[0.52, 0, 0]} material={bambooMat}>
              <boxGeometry args={[0.05, 1.8, 0.05]} />
            </mesh>
          </>
        )}

        {/* MATERIAL PROYEK & PAGAR KAYU SUDUT (Dibersihkan Saat Selesai) */}
        {phase !== 'selesai' ? (
          <>
            {/* Tumpukan Bata Oranye */}
            <mesh position={[hw * 0.62, 0.36, hd + 0.38]} material={brickMat} castShadow={shadows}>
              <boxGeometry args={[0.88, 0.52, 0.52]} />
            </mesh>
            {/* Tumpukan Batako Abu-Abu */}
            <mesh position={[hw * 0.28, 0.28, hd + 0.42]} material={concreteMat} castShadow={shadows}>
              <boxGeometry args={[0.68, 0.38, 0.44]} />
            </mesh>
            {/* Gundukan Pasir */}
            <mesh position={[-hw * 0.62, 0.34, hd + 0.38]} material={bambooMat}>
              <coneGeometry args={[0.58, 0.56, 7]} />
            </mesh>
            {/* Tumpukan Balok Kayu */}
            <mesh position={[-hw - 0.38, 0.24, 0.2]} material={woodMat}>
              <boxGeometry args={[0.38, 0.34, 1.4]} />
            </mesh>
            {/* Pagar Pembatas Kayu Sudut Proyek */}
            <mesh position={[-hw - 0.46, 0.45, -hd - 0.46]} material={woodDarkMat}>
              <boxGeometry args={[0.08, 0.85, 0.08]} />
            </mesh>
            <mesh position={[-hw + 0.4, 0.62, -hd - 0.46]} material={woodMat}>
              <boxGeometry args={[1.65, 0.08, 0.06]} />
            </mesh>
          </>
        ) : (
          /* Semak & Pot Teras Rapi Saat Rumah Selesai */
          <>
            <mesh position={[-hw * 0.55, 0.4, hd + 0.38]} material={bushMat}>
              <icosahedronGeometry args={[0.34, 0]} />
            </mesh>
            <group position={[hw * 0.55, 0.2, hd + 0.38]}>
              <mesh position={[0, 0.18, 0]} material={potMat}>
                <cylinderGeometry args={[0.18, 0.14, 0.36, 6]} />
              </mesh>
              <mesh position={[0, 0.45, 0]} material={bushMat}>
                <icosahedronGeometry args={[0.26, 0]} />
              </mesh>
            </group>
          </>
        )}
      </AssetModelLoader>
    </group>
  );
};
