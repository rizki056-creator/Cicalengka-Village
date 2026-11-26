import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { GraphicsQuality } from '../../types/game';
import { AssetModelLoader } from './AssetModelLoader';
import { BuildingSignboard } from './BuildingSignboard';
import { getLampMaterial, getPaletteMaterial, getWindowMaterial } from './paletteMaterials';

// Ref: /assets/aistudio/Isometric_Industrial_Factory_Compound_3b9f8faf.png

interface BuildingPabrikProps {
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
 * Pabrik Tekstil & Gudang Industri Low-Poly (Batch 3).
 * Mengikuti referensi Isometric_Industrial_Factory_Compound:
 * gudang utama beratap pelana biru bergelombang lengkap dinding segitiga ujung (gable),
 * skylight atap, pintu loading dock berjeruji beralur dengan bollard pengaman kuning-hitam & palet kargo,
 * kantor administrasi 2 lantai berkisi jendela + tangki oranye bertangga & pipa,
 * cerobong tinggi belang merah-putih dengan ring balkon berpagar & kepulan asap bergerak,
 * menara tangki air rangka baja silang-X, pos satpam berpalang pintu, parkir sepeda beratap biru,
 * serta pagar gerbang besi geser.
 */
export const BuildingPabrik: React.FC<BuildingPabrikProps> = ({
  title = 'PT TEKSTIL RANCAEKEK',
  subtitle = 'INDUSTRI & LOGISTIK',
  quality,
  isNight,
  compact = false,
  scale = 1,
  enableLod = false,
  playerPosRef,
  worldPosition,
}) => {
  const shadows = quality !== 'low';
  const smokeRef = useRef<THREE.Group>(null);

  useFrame(({ clock }) => {
    if (!smokeRef.current) return;
    const t = clock.elapsedTime;
    smokeRef.current.position.y = (t * 0.45) % 1.4;
    smokeRef.current.rotation.y = t * 0.25;
  });

  const compactGableGeom = useMemo(() => createGablePrismGeometry(4.2, 1.12, 0.2), []);
  const fullGableGeom = useMemo(() => createGablePrismGeometry(6.2, 1.32, 0.22), []);

  useEffect(() => {
    return () => {
      compactGableGeom.dispose();
      fullGableGeom.dispose();
    };
  }, [compactGableGeom, fullGableGeom]);

  const pavingMat = getPaletteMaterial('paving_stone');
  const concreteMat = getPaletteMaterial('concrete_grey');
  const wallMat = getPaletteMaterial('wall_cream');
  const plinthMat = getPaletteMaterial('wall_plinth_grey');
  const roofBlueMat = getPaletteMaterial('roof_industrial_blue');
  const darkBlueMat = getPaletteMaterial('trim_bank_blue');
  const shutterMat = getPaletteMaterial('roof_metal_grey');
  const steelMat = getPaletteMaterial('rail_steel');
  const darkMetalMat = getPaletteMaterial('vehicle_tire');
  const redMat = getPaletteMaterial('flag_red');
  const whiteMat = getPaletteMaterial('flag_white');
  const orangeMat = getPaletteMaterial('brick_orange');
  const crateMat = getPaletteMaterial('bamboo_light');
  const woodMat = getPaletteMaterial('wood_warm');
  const goldMat = getPaletteMaterial('trim_gold');
  const windowMat = getWindowMaterial(isNight);
  const lampMat = getLampMaterial(isNight);

  // Mode compact untuk slot utara pabrik_reserved (16x6m di dunia, kantor & papan nama menghadap timur +X)
  if (compact) {
    return (
      <group scale={scale}>
        <AssetModelLoader
          assetId="building_pabrik"
          quality={quality}
          castShadow={shadows}
          overrideFootprint={{ width: 15.2, depth: 5.6, height: 11.5 }}
          enableLod={enableLod}
          playerPosRef={playerPosRef}
          worldPosition={worldPosition}
        >
          <mesh position={[0, 0.08, 0]} material={pavingMat} receiveShadow>
            <boxGeometry args={[15.2, 0.16, 5.6]} />
          </mesh>

          {/* Plint & Gudang Utama */}
          <mesh position={[-1.6, 0.3, -0.35]} material={plinthMat} receiveShadow>
            <boxGeometry args={[9.8, 0.34, 4.35]} />
          </mesh>
          <mesh position={[-1.6, 2.35, -0.35]} material={wallMat} castShadow={shadows} receiveShadow>
            <boxGeometry args={[9.6, 3.85, 4.2]} />
          </mesh>

          {/* Atap Pelana Biru Industri + Dinding Segitiga Ujung + Skylight + Nok */}
          <mesh
            position={[-6.3, 4.25, -0.35]}
            rotation={[0, Math.PI / 2, 0]}
            geometry={compactGableGeom}
            material={wallMat}
            castShadow={shadows}
          />
          <mesh
            position={[3.1, 4.25, -0.35]}
            rotation={[0, Math.PI / 2, 0]}
            geometry={compactGableGeom}
            material={wallMat}
            castShadow={shadows}
          />
          <mesh
            position={[-1.6, 4.82, -1.16]}
            rotation={[-0.49, 0, 0]}
            material={roofBlueMat}
            castShadow={shadows}
          >
            <boxGeometry args={[10.1, 0.16, 2.55]} />
          </mesh>
          <mesh
            position={[-1.6, 4.82, 0.46]}
            rotation={[0.49, 0, 0]}
            material={roofBlueMat}
            castShadow={shadows}
          >
            <boxGeometry args={[10.1, 0.16, 2.55]} />
          </mesh>
          <mesh position={[-1.6, 5.38, -0.35]} material={darkBlueMat}>
            <boxGeometry args={[10.15, 0.16, 0.28]} />
          </mesh>
          {[-3.6, 0.4].map((sx, idx) => (
            <mesh key={idx} position={[sx, 4.92, 0.35]} rotation={[0.49, 0, 0]} material={windowMat}>
              <boxGeometry args={[2.2, 0.08, 0.72]} />
            </mesh>
          ))}

          {/* 2 Pintu Loading Dock Beralur + Kanopi + Bollard Pengaman & Palet Kargo */}
          {[-3.5, 0.1].map((dx, idx) => (
            <group key={idx} position={[dx, 0.16, 1.78]}>
              <mesh position={[0, 1.25, -0.02]} material={darkMetalMat}>
                <boxGeometry args={[2.65, 2.4, 0.1]} />
              </mesh>
              <mesh position={[0, 1.5, 0.04]} material={shutterMat}>
                <boxGeometry args={[2.55, 1.85, 0.08]} />
              </mesh>
              {[-0.55, 0, 0.55].map((sy, sIdx) => (
                <mesh key={sIdx} position={[0, 1.48 + sy, 0.09]} material={steelMat}>
                  <boxGeometry args={[2.45, 0.05, 0.03]} />
                </mesh>
              ))}
              <mesh position={[-1.45, 0.42, 0.35]} material={goldMat}>
                <cylinderGeometry args={[0.08, 0.09, 0.68, 6]} />
              </mesh>
              <mesh position={[1.45, 0.42, 0.35]} material={goldMat}>
                <cylinderGeometry args={[0.08, 0.09, 0.68, 6]} />
              </mesh>
            </group>
          ))}
          <mesh position={[-1.7, 2.95, 2.22]} rotation={[0.22, 0, 0]} material={roofBlueMat} castShadow={shadows}>
            <boxGeometry args={[6.9, 0.14, 1.1]} />
          </mesh>
          <group position={[2.25, 0.16, 2.2]}>
            <mesh position={[0, 0.08, 0]} material={woodMat}>
              <boxGeometry args={[1.0, 0.14, 0.85]} />
            </mesh>
            <mesh position={[-0.18, 0.42, 0]} material={crateMat} castShadow={shadows}>
              <boxGeometry args={[0.52, 0.52, 0.52]} />
            </mesh>
            <mesh position={[0.22, 0.36, 0.08]} material={crateMat} castShadow={shadows}>
              <boxGeometry args={[0.42, 0.42, 0.42]} />
            </mesh>
          </group>

          {/* Kantor Mini 2 Lantai Menghadap Timur (+X) */}
          <mesh position={[5.05, 1.85, 0.05]} material={wallMat} castShadow={shadows} receiveShadow>
            <boxGeometry args={[3.3, 3.45, 3.8]} />
          </mesh>
          <mesh position={[5.05, 3.74, 0.05]} material={roofBlueMat} castShadow={shadows}>
            <boxGeometry args={[3.7, 0.42, 4.15]} />
          </mesh>
          {/* Jendela Kantor 2 Lantai Bermullion (+X) */}
          <group position={[6.72, 2.55, 0.05]}>
            <mesh material={darkBlueMat}>
              <boxGeometry args={[0.1, 0.95, 2.55]} />
            </mesh>
            <mesh position={[0.03, 0, 0]} material={windowMat}>
              <boxGeometry args={[0.07, 0.78, 2.3]} />
            </mesh>
            <mesh position={[0.06, 0, 0]} material={darkBlueMat}>
              <boxGeometry args={[0.04, 0.8, 0.07]} />
            </mesh>
          </group>
          <mesh position={[6.72, 1.15, -0.65]} material={windowMat}>
            <boxGeometry args={[0.1, 0.9, 1.05]} />
          </mesh>
          <mesh position={[6.72, 1.05, 0.65]} material={darkBlueMat}>
            <boxGeometry args={[0.1, 1.85, 0.95]} />
          </mesh>
          <mesh position={[7.05, 2.08, 0.65]} rotation={[0, 0, -0.22]} material={roofBlueMat}>
            <boxGeometry args={[0.85, 0.12, 1.55]} />
          </mesh>
          <mesh position={[6.82, 2.02, 0.05]} material={lampMat}>
            <sphereGeometry args={[0.12, 6, 6]} />
          </mesh>

          {/* Cerobong Belang Merah-Putih + Ring Balkon Berpagar & Asap */}
          <group position={[-5.2, 0.16, -1.55]}>
            {[0, 1, 2, 3, 4].map((seg) => (
              <mesh
                key={seg}
                position={[0, 1.0 + seg * 1.85, 0]}
                material={seg % 2 === 0 ? whiteMat : redMat}
                castShadow={shadows}
              >
                <cylinderGeometry args={[0.6 - seg * 0.05, 0.66 - seg * 0.05, 1.85, 10]} />
              </mesh>
            ))}
            <mesh position={[0, 9.45, 0]} material={steelMat}>
              <cylinderGeometry args={[0.74, 0.74, 0.12, 10]} />
            </mesh>
            <mesh position={[0, 9.76, 0]} rotation={[Math.PI / 2, 0, 0]} material={steelMat}>
              <torusGeometry args={[0.72, 0.035, 5, 12]} />
            </mesh>
            <group ref={smokeRef} position={[0, 10.3, 0]}>
              <mesh position={[0.2, 0.4, 0]} material={whiteMat}>
                <icosahedronGeometry args={[0.52, 0]} />
              </mesh>
              <mesh position={[0.75, 1.05, -0.15]} material={concreteMat}>
                <icosahedronGeometry args={[0.38, 0]} />
              </mesh>
            </group>
          </group>
        </AssetModelLoader>
        <BuildingSignboard
          title={title}
          subtitle={subtitle}
          position={[6.85, 4.35, 0.05]}
          rotation={[0, Math.PI / 2, 0]}
          width={3.6}
          height={0.75}
          variant="modern"
          isNight={isNight}
        />
      </group>
    );
  }

  return (
    <group scale={scale}>
      <AssetModelLoader
        assetId="building_pabrik"
        quality={quality}
        castShadow={shadows}
        overrideFootprint={{ width: 21.4, depth: 15.4, height: 14.5 }}
        enableLod={enableLod}
        playerPosRef={playerPosRef}
        worldPosition={worldPosition}
      >
        {/* Pelataran Beton Kompleks Industri */}
        <mesh position={[0, 0.1, 0]} material={pavingMat} receiveShadow>
          <boxGeometry args={[21.4, 0.2, 15.4]} />
        </mesh>

        {/* Gudang Produksi Utama (Sisi Kanan-Belakang) */}
        <mesh position={[3.2, 0.4, -2.1]} material={plinthMat} receiveShadow>
          <boxGeometry args={[12.8, 0.45, 9.2]} />
        </mesh>
        <mesh position={[3.2, 3.25, -2.1]} material={wallMat} castShadow={shadows} receiveShadow>
          <boxGeometry args={[12.4, 5.3, 8.8]} />
        </mesh>

        {/* Atap Pelana Ganda Biru Industri + Dinding Segitiga Gable Depan/Belakang + Skylight */}
        {[-0.1, 6.5].map((rx, idx) => (
          <group key={idx} position={[rx, 5.9, -2.1]}>
            <mesh position={[0, 0, 4.3]} geometry={fullGableGeom} material={wallMat} castShadow={shadows} />
            <mesh position={[0, 0, -4.3]} geometry={fullGableGeom} material={wallMat} castShadow={shadows} />
            <mesh position={[-1.62, 0.66, 0]} rotation={[0, 0, 0.39]} material={roofBlueMat} castShadow={shadows}>
              <boxGeometry args={[3.55, 0.2, 9.4]} />
            </mesh>
            <mesh position={[1.62, 0.66, 0]} rotation={[0, 0, -0.39]} material={roofBlueMat} castShadow={shadows}>
              <boxGeometry args={[3.55, 0.2, 9.4]} />
            </mesh>
            <mesh position={[0, 1.32, 0]} material={darkBlueMat}>
              <boxGeometry args={[0.32, 0.18, 9.45]} />
            </mesh>
            <mesh position={[-0.9, 1.0, -1.6]} rotation={[0, 0, 0.39]} material={windowMat}>
              <boxGeometry args={[1.15, 0.12, 2.2]} />
            </mesh>
            <mesh position={[0.9, 1.0, 1.8]} rotation={[0, 0, -0.39]} material={windowMat}>
              <boxGeometry args={[1.15, 0.12, 2.2]} />
            </mesh>
          </group>
        ))}

        {/* 2 Pintu Loading Dock Beralur + Bollard Pengaman + Kanopi Biru + Palet Kargo */}
        {[1.1, 5.5].map((dx, idx) => (
          <group key={idx} position={[dx, 0.2, 2.34]}>
            <mesh position={[0, 1.55, -0.02]} material={darkMetalMat}>
              <boxGeometry args={[3.25, 3.05, 0.1]} />
            </mesh>
            <mesh position={[0, 1.95, 0.05]} material={shutterMat}>
              <boxGeometry args={[3.15, 2.2, 0.08]} />
            </mesh>
            {[-0.65, 0, 0.65].map((sy, sIdx) => (
              <mesh key={sIdx} position={[0, 1.95 + sy, 0.1]} material={steelMat}>
                <boxGeometry args={[3.05, 0.06, 0.04]} />
              </mesh>
            ))}
            <mesh position={[-1.8, 1.55, 1.75]} material={steelMat} castShadow={shadows}>
              <boxGeometry args={[0.18, 3.1, 0.18]} />
            </mesh>
            <mesh position={[1.8, 1.55, 1.75]} material={steelMat} castShadow={shadows}>
              <boxGeometry args={[0.18, 3.1, 0.18]} />
            </mesh>
            <mesh position={[-1.95, 0.45, 2.05]} material={goldMat}>
              <cylinderGeometry args={[0.1, 0.11, 0.85, 6]} />
            </mesh>
            <mesh position={[1.95, 0.45, 2.05]} material={goldMat}>
              <cylinderGeometry args={[0.1, 0.11, 0.85, 6]} />
            </mesh>
          </group>
        ))}
        <mesh position={[3.3, 3.55, 3.25]} rotation={[0.24, 0, 0]} material={roofBlueMat} castShadow={shadows}>
          <boxGeometry args={[9.4, 0.18, 2.4]} />
        </mesh>
        {/* Palet & Kardus Kargo di Teras Dock */}
        <group position={[-1.4, 0.2, 3.35]}>
          <mesh position={[0, 0.12, 0]} material={woodMat}>
            <boxGeometry args={[1.3, 0.18, 1.1]} />
          </mesh>
          <mesh position={[-0.25, 0.55, 0]} material={crateMat} castShadow={shadows}>
            <boxGeometry args={[0.68, 0.68, 0.68]} />
          </mesh>
          <mesh position={[0.3, 0.48, 0.15]} material={crateMat} castShadow={shadows}>
            <boxGeometry args={[0.55, 0.55, 0.55]} />
          </mesh>
          <mesh position={[0, 1.05, 0]} material={crateMat} castShadow={shadows}>
            <boxGeometry args={[0.55, 0.5, 0.55]} />
          </mesh>
        </group>

        {/* Kantor Administrasi 2 Lantai di Sisi Kiri Bermullion */}
        <mesh position={[-6.4, 2.35, -0.3]} material={wallMat} castShadow={shadows} receiveShadow>
          <boxGeometry args={[6.4, 4.3, 6.2]} />
        </mesh>
        <mesh position={[-6.4, 4.82, -0.3]} rotation={[0, 0, 0.2]} material={roofBlueMat} castShadow={shadows}>
          <boxGeometry args={[6.9, 0.26, 6.6]} />
        </mesh>
        <group position={[-6.4, 3.35, 2.84]}>
          <mesh material={darkBlueMat}>
            <boxGeometry args={[4.95, 1.05, 0.1]} />
          </mesh>
          <mesh position={[0, 0, 0.03]} material={windowMat}>
            <boxGeometry args={[4.65, 0.86, 0.07]} />
          </mesh>
          {[-1.55, 0, 1.55].map((mx, idx) => (
            <mesh key={idx} position={[mx, 0, 0.07]} material={darkBlueMat}>
              <boxGeometry args={[0.08, 0.88, 0.04]} />
            </mesh>
          ))}
        </group>
        <group position={[-7.2, 1.65, 2.84]}>
          <mesh material={darkBlueMat}>
            <boxGeometry args={[3.2, 1.02, 0.1]} />
          </mesh>
          <mesh position={[0, 0, 0.03]} material={windowMat}>
            <boxGeometry args={[2.95, 0.84, 0.07]} />
          </mesh>
          <mesh position={[0, 0, 0.07]} material={darkBlueMat}>
            <boxGeometry args={[0.08, 0.86, 0.04]} />
          </mesh>
        </group>
        {/* Portiko Masuk Kantor */}
        <mesh position={[-4.5, 2.65, 3.45]} rotation={[0.25, 0, 0]} material={roofBlueMat} castShadow={shadows}>
          <boxGeometry args={[2.5, 0.18, 1.4]} />
        </mesh>
        <mesh position={[-4.5, 1.45, 2.84]} material={darkBlueMat}>
          <boxGeometry args={[1.45, 2.05, 0.1]} />
        </mesh>
        <mesh position={[-5.45, 1.35, 3.9]} material={wallMat}>
          <boxGeometry args={[0.28, 2.3, 0.28]} />
        </mesh>
        <mesh position={[-3.55, 1.35, 3.9]} material={wallMat}>
          <boxGeometry args={[0.28, 2.3, 0.28]} />
        </mesh>

        {/* Tangki Cairan Oranye Bertangga & Pipa Baja Overhead di Belakang Kantor */}
        <group position={[-8.6, 0.2, -4.5]}>
          <mesh position={[0, 0.25, 0]} material={plinthMat}>
            <cylinderGeometry args={[1.2, 1.25, 0.5, 10]} />
          </mesh>
          <mesh position={[0, 1.55, 0]} material={orangeMat} castShadow={shadows}>
            <cylinderGeometry args={[1.05, 1.05, 2.35, 10]} />
          </mesh>
          <mesh position={[0, 2.8, 0]} material={orangeMat}>
            <coneGeometry args={[1.08, 0.4, 10]} />
          </mesh>
          <mesh position={[-1.08, 1.55, 0]} material={steelMat}>
            <boxGeometry args={[0.08, 2.5, 0.38]} />
          </mesh>
          <mesh position={[1.4, 2.95, 0.3]} material={steelMat}>
            <boxGeometry args={[2.8, 0.22, 0.22]} />
          </mesh>
          <mesh position={[2.7, 2.45, 0.3]} material={steelMat}>
            <boxGeometry args={[0.22, 1.1, 0.22]} />
          </mesh>
        </group>

        {/* Cerobong Asap Belang Merah-Putih + Ring Balkon Berpagar & Kepulan Asap */}
        <group position={[-5.4, 0.2, -5.6]}>
          {[0, 1, 2, 3, 4, 5].map((seg) => (
            <mesh
              key={seg}
              position={[0, 1.05 + seg * 1.9, 0]}
              material={seg % 2 === 0 ? whiteMat : redMat}
              castShadow={shadows}
            >
              <cylinderGeometry args={[0.88 - seg * 0.06, 0.96 - seg * 0.06, 1.9, 10]} />
            </mesh>
          ))}
          <mesh position={[0, 11.15, 0]} material={steelMat}>
            <cylinderGeometry args={[1.08, 1.08, 0.16, 10]} />
          </mesh>
          <mesh position={[0, 11.65, 0]} rotation={[Math.PI / 2, 0, 0]} material={steelMat}>
            <torusGeometry args={[1.05, 0.045, 6, 14]} />
          </mesh>
          {[0, 1, 2, 3, 4, 5].map((pIdx) => {
            const ang = (pIdx / 6) * Math.PI * 2;
            return (
              <mesh
                key={pIdx}
                position={[Math.cos(ang) * 1.04, 11.4, Math.sin(ang) * 1.04]}
                material={steelMat}
              >
                <boxGeometry args={[0.06, 0.5, 0.06]} />
              </mesh>
            );
          })}
          <group ref={smokeRef} position={[0, 12.6, 0]}>
            <mesh position={[0.25, 0.35, 0]} material={whiteMat}>
              <icosahedronGeometry args={[0.72, 0]} />
            </mesh>
            <mesh position={[0.95, 1.05, -0.2]} material={concreteMat}>
              <icosahedronGeometry args={[0.52, 0]} />
            </mesh>
          </group>
        </group>

        {/* Menara Tangki Air Rangka Baja Silang-X di Belakang Gudang */}
        <group position={[6.5, 0.2, -6.2]}>
          {[
            [-0.75, -0.75],
            [0.75, -0.75],
            [-0.75, 0.75],
            [0.75, 0.75],
          ].map(([lx, lz], idx) => (
            <mesh key={idx} position={[lx, 2.8, lz]} material={steelMat}>
              <boxGeometry args={[0.16, 5.6, 0.16]} />
            </mesh>
          ))}
          {[1.8, 3.8].map((by, idx) => (
            <group key={idx} position={[0, by, 0]}>
              <mesh position={[0, 0, 0.75]} rotation={[0, 0, 0.65]} material={steelMat}>
                <boxGeometry args={[0.08, 2.1, 0.08]} />
              </mesh>
              <mesh position={[0, 0, 0.75]} rotation={[0, 0, -0.65]} material={steelMat}>
                <boxGeometry args={[0.08, 2.1, 0.08]} />
              </mesh>
            </group>
          ))}
          <mesh position={[0, 5.6, 0]} material={steelMat}>
            <boxGeometry args={[1.9, 0.18, 1.9]} />
          </mesh>
          <mesh position={[0, 6.75, 0]} material={concreteMat} castShadow={shadows}>
            <cylinderGeometry args={[1.25, 1.25, 2.1, 10]} />
          </mesh>
          <mesh position={[0, 8.0, 0]} material={roofBlueMat}>
            <coneGeometry args={[1.32, 0.55, 10]} />
          </mesh>
        </group>

        {/* Pos Satpam & Palang Pintu + Parkiran Sepeda Pekerja di Halaman Depan Kiri */}
        <group position={[-4.5, 0.2, 6.1]}>
          <mesh position={[0, 1.25, 0]} material={wallMat} castShadow={shadows}>
            <boxGeometry args={[2.1, 2.4, 2.1]} />
          </mesh>
          <mesh position={[0, 2.75, 0]} rotation={[0, Math.PI / 4, 0]} material={roofBlueMat} castShadow={shadows}>
            <coneGeometry args={[1.85, 0.95, 4]} />
          </mesh>
          <mesh position={[0, 1.45, 1.07]} material={windowMat}>
            <boxGeometry args={[1.3, 0.9, 0.08]} />
          </mesh>
          {/* Palang Pintu Pos Satpam */}
          <mesh position={[1.4, 0.92, 0.6]} rotation={[0, 0, 0.14]} material={redMat}>
            <boxGeometry args={[2.2, 0.1, 0.1]} />
          </mesh>
        </group>

        {/* Kanopi Parkir Sepeda Biru + 3 Sepeda Pekerja */}
        <group position={[-8.2, 0.2, 4.9]}>
          {[
            [-1.7, -1.0],
            [1.7, -1.0],
            [-1.7, 1.0],
            [1.7, 1.0],
          ].map(([px, pz], idx) => (
            <mesh key={idx} position={[px, 1.1, pz]} material={steelMat}>
              <cylinderGeometry args={[0.06, 0.06, 2.2, 6]} />
            </mesh>
          ))}
          <mesh position={[0, 2.25, 0]} rotation={[0.15, 0, 0]} material={roofBlueMat} castShadow={shadows}>
            <boxGeometry args={[3.9, 0.14, 2.5]} />
          </mesh>
          {[-1.05, 0, 1.05].map((bx, idx) => (
            <group key={idx} position={[bx, 0, 0]}>
              <mesh position={[0, 0.28, -0.38]} rotation={[0, Math.PI / 2, 0]} material={darkMetalMat}>
                <torusGeometry args={[0.24, 0.045, 5, 10]} />
              </mesh>
              <mesh position={[0, 0.28, 0.38]} rotation={[0, Math.PI / 2, 0]} material={darkMetalMat}>
                <torusGeometry args={[0.24, 0.045, 5, 10]} />
              </mesh>
              <mesh position={[0, 0.56, 0]} material={idx === 1 ? redMat : darkBlueMat}>
                <boxGeometry args={[0.07, 0.08, 0.85]} />
              </mesh>
              <mesh position={[0, 0.78, 0.32]} material={steelMat}>
                <boxGeometry args={[0.42, 0.06, 0.06]} />
              </mesh>
            </group>
          ))}
        </group>

        {/* Pagar Perimeter & Gerbang Besi Geser Terbuka + Lampu Sorot */}
        {[-7.2, 6.2].map((fx, idx) => (
          <group key={idx} position={[fx, 0.2, 7.45]}>
            <mesh position={[0, 0.65, 0]} material={wallMat}>
              <boxGeometry args={[5.8, 1.3, 0.26]} />
            </mesh>
            <mesh position={[-2.9, 0.85, 0]} material={plinthMat}>
              <boxGeometry args={[0.45, 1.7, 0.45]} />
            </mesh>
            <mesh position={[2.9, 0.85, 0]} material={plinthMat}>
              <boxGeometry args={[0.45, 1.7, 0.45]} />
            </mesh>
            <mesh position={[2.9, 0.25, 0]} material={goldMat}>
              <boxGeometry args={[0.5, 0.22, 0.5]} />
            </mesh>
          </group>
        ))}
        <mesh position={[-1.4, 0.85, 7.45]} material={steelMat}>
          <boxGeometry args={[3.2, 1.2, 0.12]} />
        </mesh>
        <mesh position={[3.3, 4.35, 3.8]} material={lampMat}>
          <boxGeometry args={[1.6, 0.16, 0.24]} />
        </mesh>
      </AssetModelLoader>

      <BuildingSignboard
        title={title}
        subtitle={subtitle}
        position={[3.2, 5.55, 2.45]}
        width={6.2}
        height={0.95}
        variant="modern"
        isNight={isNight}
      />
    </group>
  );
};
