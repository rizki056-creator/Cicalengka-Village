import React from 'react';
import { Text } from '@react-three/drei';
import { CuboidCollider, RigidBody } from '@react-three/rapier';
import * as THREE from 'three';
import type { GraphicsQuality } from '../../types/game';
import { getCustomColorMaterial, getLampMaterial, getPaletteMaterial } from './paletteMaterials';

interface ArenaProps {
  title: string;
  subtitle?: string;
  quality: GraphicsQuality;
  isNight: boolean;
}

/**
 * Lapangan Futsal Outdoor 24x14m dengan garis putih, gawang + jaring 3D,
 * pagar rendah berbukaan gerbang di tengah sisi utara & selatan, lampu sorot, dan loket papan skor.
 * Pivot bertumpu di y = 0.
 */
export const ArenaFutsal3D: React.FC<ArenaProps> = React.memo(({
  title,
  subtitle = 'FUTSAL MULTIPLAYER 5v5',
  quality,
  isNight,
}) => {
  const shadows = quality !== 'low';
  const turfMat = getCustomColorMaterial('#15803d', { roughness: 0.9 });
  const turfStripeMat = getCustomColorMaterial('#166534', { roughness: 0.92 });
  const tarmacMat = getPaletteMaterial('paving_stone');
  const lineMat = getPaletteMaterial('road_marking');
  const postMat = getCustomColorMaterial('#f8fafc', { roughness: 0.45 });
  const netMat = React.useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#e2e8f0',
        roughness: 0.85,
        transparent: true,
        opacity: 0.55,
        wireframe: true,
      }),
    []
  );
  React.useEffect(() => () => netMat.dispose(), [netMat]);
  const railMat = getPaletteMaterial('trim_mart_blue');
  const darkMetalMat = getPaletteMaterial('vehicle_bumper_dark');
  const benchMat = getPaletteMaterial('wood_warm');
  const lampMat = getLampMaterial(isNight);

  const length = 24;
  const width = 14;
  const halfL = length / 2;
  const halfW = width / 2;

  return (
    <group>
      {/* Pondasi Paving Sekitar Lapangan */}
      <mesh position={[0, 0.015, 0]} rotation={[-Math.PI / 2, 0, 0]} material={tarmacMat} receiveShadow>
        <planeGeometry args={[length + 2.4, width + 3.2]} />
      </mesh>

      {/* Rumput Sintetis & Garis-Garis */}
      <mesh position={[0, 0.03, 0]} rotation={[-Math.PI / 2, 0, 0]} material={turfMat} receiveShadow>
        <planeGeometry args={[length, width]} />
      </mesh>
      {[-9, -3, 3, 9].map((sx, idx) => (
        <mesh
          key={`stripe_${idx}`}
          position={[sx, 0.034, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
          material={turfStripeMat}
          receiveShadow
        >
          <planeGeometry args={[3, width]} />
        </mesh>
      ))}

      {/* Garis Tepi, Garis Tengah & Lingkaran Tengah */}
      <mesh position={[0, 0.04, -halfW + 0.25]} rotation={[-Math.PI / 2, 0, 0]} material={lineMat}>
        <planeGeometry args={[length - 0.5, 0.14]} />
      </mesh>
      <mesh position={[0, 0.04, halfW - 0.25]} rotation={[-Math.PI / 2, 0, 0]} material={lineMat}>
        <planeGeometry args={[length - 0.5, 0.14]} />
      </mesh>
      <mesh position={[-halfL + 0.25, 0.04, 0]} rotation={[-Math.PI / 2, 0, 0]} material={lineMat}>
        <planeGeometry args={[0.14, width - 0.5]} />
      </mesh>
      <mesh position={[halfL - 0.25, 0.04, 0]} rotation={[-Math.PI / 2, 0, 0]} material={lineMat}>
        <planeGeometry args={[0.14, width - 0.5]} />
      </mesh>
      <mesh position={[0, 0.04, 0]} rotation={[-Math.PI / 2, 0, 0]} material={lineMat}>
        <planeGeometry args={[0.14, width - 0.5]} />
      </mesh>
      <mesh position={[0, 0.042, 0]} rotation={[-Math.PI / 2, 0, 0]} material={lineMat}>
        <ringGeometry args={[2.1, 2.25, 24]} />
      </mesh>

      {/* Kotak Penalti Barat & Timur + Bendera Sudut */}
      {[-1, 1].map((side) => {
        const boxCenterX = side * (halfL - 2.3);
        const boxLineX = side * (halfL - 4.4);
        return (
          <group key={`penalty_${side}`}>
            <mesh position={[boxLineX, 0.04, 0]} rotation={[-Math.PI / 2, 0, 0]} material={lineMat}>
              <planeGeometry args={[0.14, 7.2]} />
            </mesh>
            <mesh position={[boxCenterX, 0.04, -3.6]} rotation={[-Math.PI / 2, 0, 0]} material={lineMat}>
              <planeGeometry args={[4.2, 0.14]} />
            </mesh>
            <mesh position={[boxCenterX, 0.04, 3.6]} rotation={[-Math.PI / 2, 0, 0]} material={lineMat}>
              <planeGeometry args={[4.2, 0.14]} />
            </mesh>
            <mesh position={[side * (halfL - 3.6), 0.042, 0]} rotation={[-Math.PI / 2, 0, 0]} material={lineMat}>
              <circleGeometry args={[0.16, 12]} />
            </mesh>
          </group>
        );
      })}
      {[
        [-halfL + 0.35, -halfW + 0.35],
        [halfL - 0.35, -halfW + 0.35],
        [-halfL + 0.35, halfW - 0.35],
        [halfL - 0.35, halfW - 0.35],
      ].map(([fx, fz], idx) => (
        <group key={`cflag_${idx}`} position={[fx, 0, fz]}>
          <mesh position={[0, 0.45, 0]} material={postMat}>
            <cylinderGeometry args={[0.03, 0.03, 0.9, 6]} />
          </mesh>
          <mesh position={[0.14, 0.8, 0]}>
            <boxGeometry args={[0.28, 0.18, 0.03]} />
            <meshStandardMaterial color="#facc15" roughness={0.5} />
          </mesh>
        </group>
      ))}

      {/* Gawang Barat (-X) & Gawang Timur (+X) */}
      {[-1, 1].map((side) => {
        const gx = side * (halfL - 0.2);
        const backX = gx + side * 0.95;
        return (
          <group key={`goal_${side}`}>
            <mesh position={[gx, 1.05, -2.0]} material={postMat} castShadow={shadows}>
              <cylinderGeometry args={[0.07, 0.07, 2.1, 8]} />
            </mesh>
            <mesh position={[gx, 1.05, 2.0]} material={postMat} castShadow={shadows}>
              <cylinderGeometry args={[0.07, 0.07, 2.1, 8]} />
            </mesh>
            <mesh position={[gx, 2.08, 0]} rotation={[Math.PI / 2, 0, 0]} material={postMat} castShadow={shadows}>
              <cylinderGeometry args={[0.07, 0.07, 4.12, 8]} />
            </mesh>
            <mesh position={[(gx + backX) / 2, 1.04, 0]} material={netMat}>
              <boxGeometry args={[0.95, 2.02, 4.0]} />
            </mesh>
          </group>
        );
      })}

      {/* Pagar Pembatas Rendah Sisi Lapangan (Terbuka Lebar 5.4m di Tengah Utara & Selatan agar bebas masuk) */}
      <RigidBody type="fixed" colliders={false}>
        {/* Utara (z = -halfW - 0.15) kiri & kanan gerbang */}
        <CuboidCollider args={[4.6, 0.45, 0.12]} position={[-7.3, 0.45, -halfW - 0.15]} />
        <CuboidCollider args={[4.6, 0.45, 0.12]} position={[7.3, 0.45, -halfW - 0.15]} />
        {/* Selatan (z = +halfW + 0.15) kiri & kanan gerbang */}
        <CuboidCollider args={[4.6, 0.45, 0.12]} position={[-7.3, 0.45, halfW + 0.15]} />
        <CuboidCollider args={[4.6, 0.45, 0.12]} position={[7.3, 0.45, halfW + 0.15]} />
        {/* Sisi Barat & Timur di luar mulut gawang */}
        <CuboidCollider args={[0.12, 0.45, 2.3]} position={[-halfL - 0.15, 0.45, -4.6]} />
        <CuboidCollider args={[0.12, 0.45, 2.3]} position={[-halfL - 0.15, 0.45, 4.6]} />
        <CuboidCollider args={[0.12, 0.45, 2.3]} position={[halfL + 0.15, 0.45, -4.6]} />
        <CuboidCollider args={[0.12, 0.45, 2.3]} position={[halfL + 0.15, 0.45, 4.6]} />

        {[-7.3, 7.3].map((rx, i) => (
          <React.Fragment key={`rail_ns_${i}`}>
            <mesh position={[rx, 0.42, -halfW - 0.15]} material={railMat} castShadow={shadows}>
              <boxGeometry args={[9.2, 0.72, 0.16]} />
            </mesh>
            <mesh position={[rx, 0.42, halfW + 0.15]} material={railMat} castShadow={shadows}>
              <boxGeometry args={[9.2, 0.72, 0.16]} />
            </mesh>
          </React.Fragment>
        ))}
        {[-4.6, 4.6].map((rz, i) => (
          <React.Fragment key={`rail_ew_${i}`}>
            <mesh position={[-halfL - 0.15, 0.42, rz]} material={railMat} castShadow={shadows}>
              <boxGeometry args={[0.16, 0.72, 4.6]} />
            </mesh>
            <mesh position={[halfL + 0.15, 0.42, rz]} material={railMat} castShadow={shadows}>
              <boxGeometry args={[0.16, 0.72, 4.6]} />
            </mesh>
          </React.Fragment>
        ))}
      </RigidBody>

      {/* Penanda Karpet Pintu Masuk Utara (Bebas Hambatan di x = 0) */}
      <mesh position={[0, 0.042, -halfW - 0.35]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[4.4, 1.5]} />
        <meshStandardMaterial color="#22c55e" roughness={0.75} />
      </mesh>
      <Text
        position={[0, 0.06, -halfW - 0.45]}
        rotation={[-Math.PI / 2, 0, 0]}
        fontSize={0.42}
        color="#ffffff"
        anchorX="center"
        anchorY="middle"
      >
        MASUK FUTSAL ▾
      </Text>

      {/* 4 Tiang Lampu Sorot Sudut + Bangku Tim & Rak Bola */}
      {[
        [-halfL + 0.5, -halfW - 0.5],
        [halfL - 0.5, -halfW - 0.5],
        [-halfL + 0.5, halfW + 0.5],
        [halfL - 0.5, halfW + 0.5],
      ].map(([lx, lz], idx) => (
        <group key={`fl_${idx}`} position={[lx, 0, lz]}>
          <mesh position={[0, 3.1, 0]} material={darkMetalMat} castShadow={shadows}>
            <cylinderGeometry args={[0.09, 0.12, 6.2, 6]} />
          </mesh>
          <mesh position={[0, 6.1, 0]} material={lampMat}>
            <boxGeometry args={[0.9, 0.35, 0.45]} />
          </mesh>
        </group>
      ))}
      <mesh position={[-5.2, 0.25, halfW + 0.9]} material={benchMat} castShadow={shadows}>
        <boxGeometry args={[4.4, 0.45, 0.65]} />
      </mesh>
      <mesh position={[5.2, 0.25, halfW + 0.9]} material={benchMat} castShadow={shadows}>
        <boxGeometry args={[4.4, 0.45, 0.65]} />
      </mesh>
      {/* Bola Cadangan di Samping Bangku Selatan */}
      {[8.2, 8.75].map((bx, idx) => (
        <mesh key={`fball_${idx}`} position={[bx, 0.22, halfW + 0.85]} castShadow={shadows}>
          <icosahedronGeometry args={[0.21, 1]} />
          <meshStandardMaterial color="#f8fafc" roughness={0.5} />
        </mesh>
      ))}

      {/* Loket / Papan Skor Arena di Sisi Kiri Gerbang Utara (Tidak Menghalangi Pintu Masuk) */}
      <group position={[-4.8, 0, -halfW - 0.85]}>
        <RigidBody type="fixed" colliders={false}>
          <CuboidCollider args={[1.55, 1.3, 0.28]} position={[0, 1.3, 0]} />
          <mesh position={[-1.35, 1.35, 0]} material={darkMetalMat}>
            <cylinderGeometry args={[0.07, 0.08, 2.7, 6]} />
          </mesh>
          <mesh position={[1.35, 1.35, 0]} material={darkMetalMat}>
            <cylinderGeometry args={[0.07, 0.08, 2.7, 6]} />
          </mesh>
          <mesh position={[0, 2.45, 0]} material={darkMetalMat} castShadow={shadows}>
            <boxGeometry args={[3.4, 1.05, 0.24]} />
          </mesh>
        </RigidBody>
        <Text
          position={[0, 2.62, 0.14]}
          fontSize={0.26}
          color="#fef08a"
          anchorX="center"
          anchorY="middle"
        >
          {title.toUpperCase()}
        </Text>
        <Text
          position={[0, 2.26, 0.14]}
          fontSize={0.17}
          color="#e2e8f0"
          anchorX="center"
          anchorY="middle"
        >
          {subtitle}
        </Text>
      </group>
    </group>
  );
});

/**
 * Lapangan Streetball / Basket 22x14m dengan ring basket standar 3.05m + jaring,
 * garis 3 poin, pagar rendah berbukaan gerbang utara & selatan, serta papan skor/loket.
 */
export const ArenaBasket3D: React.FC<ArenaProps> = React.memo(({
  title,
  subtitle = 'BASKET STREETBALL 3PT',
  quality,
  isNight,
}) => {
  const shadows = quality !== 'low';
  const courtMat = getCustomColorMaterial('#2563eb', { roughness: 0.82 });
  const keyMat = getCustomColorMaterial('#ea580c', { roughness: 0.85 });
  const pavingMat = getPaletteMaterial('paving_stone');
  const lineMat = getPaletteMaterial('road_marking');
  const boardMat = getCustomColorMaterial('#f8fafc', { roughness: 0.35 });
  const rimMat = getCustomColorMaterial('#ef4444', { roughness: 0.4 });
  const benchMat = getPaletteMaterial('wood_warm');
  const darkMetalMat = getPaletteMaterial('vehicle_bumper_dark');
  const lampMat = getLampMaterial(isNight);
  const hoopNetMat = React.useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#f8fafc',
        roughness: 0.8,
        transparent: true,
        opacity: 0.7,
        wireframe: true,
      }),
    []
  );
  React.useEffect(() => () => hoopNetMat.dispose(), [hoopNetMat]);

  const length = 22;
  const width = 14;
  const halfL = length / 2;
  const halfW = width / 2;
  const hoopXOffset = halfL - 1.35; // 9.65m

  return (
    <group>
      <mesh position={[0, 0.015, 0]} rotation={[-Math.PI / 2, 0, 0]} material={pavingMat} receiveShadow>
        <planeGeometry args={[length + 2.4, width + 3.2]} />
      </mesh>
      <mesh position={[0, 0.03, 0]} rotation={[-Math.PI / 2, 0, 0]} material={courtMat} receiveShadow>
        <planeGeometry args={[length, width]} />
      </mesh>

      {/* Garis Tepi Lapangan Basket */}
      <mesh position={[0, 0.04, -halfW + 0.22]} rotation={[-Math.PI / 2, 0, 0]} material={lineMat}>
        <planeGeometry args={[length - 0.44, 0.14]} />
      </mesh>
      <mesh position={[0, 0.04, halfW - 0.22]} rotation={[-Math.PI / 2, 0, 0]} material={lineMat}>
        <planeGeometry args={[length - 0.44, 0.14]} />
      </mesh>
      <mesh position={[-halfL + 0.22, 0.04, 0]} rotation={[-Math.PI / 2, 0, 0]} material={lineMat}>
        <planeGeometry args={[0.14, width - 0.44]} />
      </mesh>
      <mesh position={[halfL - 0.22, 0.04, 0]} rotation={[-Math.PI / 2, 0, 0]} material={lineMat}>
        <planeGeometry args={[0.14, width - 0.44]} />
      </mesh>

      {/* Area Key Oranye, Lingkaran Free-Throw & Garis Tengah */}
      {[-1, 1].map((side) => (
        <React.Fragment key={`key_${side}`}>
          <mesh
            position={[side * (halfL - 2.4), 0.035, 0]}
            rotation={[-Math.PI / 2, 0, 0]}
            material={keyMat}
          >
            <planeGeometry args={[4.4, 4.2]} />
          </mesh>
          <mesh
            position={[side * (halfL - 4.6), 0.042, 0]}
            rotation={[-Math.PI / 2, 0, 0]}
            material={lineMat}
          >
            <ringGeometry args={[1.45, 1.58, 20]} />
          </mesh>
        </React.Fragment>
      ))}
      <mesh position={[0, 0.04, 0]} rotation={[-Math.PI / 2, 0, 0]} material={lineMat}>
        <planeGeometry args={[0.14, width - 0.5]} />
      </mesh>
      <mesh position={[0, 0.042, 0]} rotation={[-Math.PI / 2, 0, 0]} material={lineMat}>
        <ringGeometry args={[1.8, 1.94, 24]} />
      </mesh>

      {/* Garis 3 Poin */}
      {[-1, 1].map((side) => (
        <mesh
          key={`3pt_${side}`}
          position={[side * hoopXOffset, 0.042, 0]}
          rotation={[-Math.PI / 2, 0, side === -1 ? -Math.PI / 2 : Math.PI / 2]}
          material={lineMat}
        >
          <ringGeometry args={[6.1, 6.24, 24, 1, 0, Math.PI]} />
        </mesh>
      ))}

      {/* 2 Tiang & Ring Basket (y = 3.05m) + Kotak Bidik Papan Pantul + Jaring Ring */}
      {[-1, 1].map((side) => {
        const stanchionX = side * (halfL - 0.45);
        const rimX = side * hoopXOffset;
        return (
          <group key={`hoop_${side}`}>
            <RigidBody type="fixed" colliders={false}>
              <CuboidCollider args={[0.35, 1.7, 0.35]} position={[stanchionX, 1.7, 0]} />
              <mesh position={[stanchionX, 1.85, 0]} material={darkMetalMat} castShadow={shadows}>
                <boxGeometry args={[0.26, 3.7, 0.26]} />
              </mesh>
              <mesh
                position={[(stanchionX + rimX) / 2, 3.35, 0]}
                material={darkMetalMat}
                castShadow={shadows}
              >
                <boxGeometry args={[Math.abs(stanchionX - rimX) + 0.15, 0.16, 0.18]} />
              </mesh>
              <mesh position={[rimX + side * 0.25, 3.45, 0]} material={boardMat} castShadow={shadows}>
                <boxGeometry args={[0.1, 1.1, 1.75]} />
              </mesh>
              <mesh position={[rimX + side * 0.19, 3.32, 0]} material={rimMat}>
                <boxGeometry args={[0.03, 0.46, 0.66]} />
              </mesh>
              <mesh position={[rimX, 3.05, 0]} rotation={[Math.PI / 2, 0, 0]} material={rimMat}>
                <torusGeometry args={[0.28, 0.04, 8, 18]} />
              </mesh>
              <mesh position={[rimX, 2.83, 0]} material={hoopNetMat}>
                <cylinderGeometry args={[0.26, 0.17, 0.44, 10, 1, true]} />
              </mesh>
            </RigidBody>
          </group>
        );
      })}

      {/* Pagar Pembatas Rendah Sisi Lapangan Basket (Terbuka Lebar 5.4m di Utara & Selatan) */}
      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider args={[4.1, 0.45, 0.12]} position={[-6.8, 0.45, -halfW - 0.15]} />
        <CuboidCollider args={[4.1, 0.45, 0.12]} position={[6.8, 0.45, -halfW - 0.15]} />
        <CuboidCollider args={[4.1, 0.45, 0.12]} position={[-6.8, 0.45, halfW + 0.15]} />
        <CuboidCollider args={[4.1, 0.45, 0.12]} position={[6.8, 0.45, halfW + 0.15]} />
        {[-6.8, 6.8].map((rx, i) => (
          <React.Fragment key={`brail_ns_${i}`}>
            <mesh position={[rx, 0.4, -halfW - 0.15]} material={keyMat} castShadow={shadows}>
              <boxGeometry args={[8.2, 0.68, 0.16]} />
            </mesh>
            <mesh position={[rx, 0.4, halfW + 0.15]} material={keyMat} castShadow={shadows}>
              <boxGeometry args={[8.2, 0.68, 0.16]} />
            </mesh>
          </React.Fragment>
        ))}
      </RigidBody>

      {/* Penanda Pintu Masuk Utara Basket (Bebas Hambatan di x = 0) */}
      <mesh position={[0, 0.042, -halfW - 0.35]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[4.4, 1.5]} />
        <meshStandardMaterial color="#f97316" roughness={0.75} />
      </mesh>
      <Text
        position={[0, 0.06, -halfW - 0.45]}
        rotation={[-Math.PI / 2, 0, 0]}
        fontSize={0.42}
        color="#ffffff"
        anchorX="center"
        anchorY="middle"
      >
        MASUK BASKET ▾
      </Text>

      {/* Lampu Sorot Sudut + Bangku Pemain & Rak Bola */}
      {[
        [-halfL + 0.6, -halfW - 0.5],
        [halfL - 0.6, -halfW - 0.5],
        [-halfL + 0.6, halfW + 0.5],
        [halfL - 0.6, halfW + 0.5],
      ].map(([lx, lz], idx) => (
        <group key={`bfl_${idx}`} position={[lx, 0, lz]}>
          <mesh position={[0, 3.1, 0]} material={darkMetalMat}>
            <cylinderGeometry args={[0.09, 0.12, 6.2, 6]} />
          </mesh>
          <mesh position={[0, 6.1, 0]} material={lampMat}>
            <boxGeometry args={[0.9, 0.35, 0.45]} />
          </mesh>
        </group>
      ))}
      <mesh position={[-5.0, 0.25, halfW + 0.9]} material={benchMat} castShadow={shadows}>
        <boxGeometry args={[4.0, 0.45, 0.65]} />
      </mesh>
      <mesh position={[5.0, 0.25, halfW + 0.9]} material={benchMat} castShadow={shadows}>
        <boxGeometry args={[4.0, 0.45, 0.65]} />
      </mesh>
      {[7.7, 8.28].map((bx, idx) => (
        <mesh key={`bball_${idx}`} position={[bx, 0.24, halfW + 0.85]} castShadow={shadows}>
          <icosahedronGeometry args={[0.23, 1]} />
          <meshStandardMaterial color="#ea580c" roughness={0.55} />
        </mesh>
      ))}

      {/* Loket / Papan Skor di Sisi Kiri Gerbang Utara (Tidak Menghalangi Pintu Masuk) */}
      <group position={[-4.6, 0, -halfW - 0.85]}>
        <RigidBody type="fixed" colliders={false}>
          <CuboidCollider args={[1.55, 1.3, 0.28]} position={[0, 1.3, 0]} />
          <mesh position={[-1.35, 1.35, 0]} material={darkMetalMat}>
            <cylinderGeometry args={[0.07, 0.08, 2.7, 6]} />
          </mesh>
          <mesh position={[1.35, 1.35, 0]} material={darkMetalMat}>
            <cylinderGeometry args={[0.07, 0.08, 2.7, 6]} />
          </mesh>
          <mesh position={[0, 2.45, 0]} material={keyMat} castShadow={shadows}>
            <boxGeometry args={[3.4, 1.05, 0.24]} />
          </mesh>
        </RigidBody>
        <Text position={[0, 2.62, 0.14]} fontSize={0.26} color="#ffffff" anchorX="center" anchorY="middle">
          {title.toUpperCase()}
        </Text>
        <Text position={[0, 2.26, 0.14]} fontSize={0.17} color="#fef08a" anchorX="center" anchorY="middle">
          {subtitle}
        </Text>
      </group>
    </group>
  );
});

/**
 * Sirkuit Balap Motor: Gantry Start/Finish melintang jalan z=90 + Booth Paddock di z=103.5 + Loket di z=97.5.
 * Diposisikan di pusat koordinat venue (0, 90), sehingga jalan z=90 tetap bebas hambatan untuk motor!
 */
export const SirkuitBalapMotor3D: React.FC<ArenaProps> = React.memo(({
  title,
  subtitle = 'SIRKUIT BALAP MOTOR 2 LAP',
  quality,
  isNight,
}) => {
  const shadows = quality !== 'low';
  const darkMetalMat = getPaletteMaterial('vehicle_bumper_dark');
  const redMat = getPaletteMaterial('trim_mart_red');
  const whiteMat = getPaletteMaterial('road_marking');
  const paddockRoofMat = getPaletteMaterial('roof_industrial_blue');
  const pavingMat = getPaletteMaterial('paving_stone');
  const lampMat = getLampMaterial(isNight);

  return (
    <group>
      {/* Garis Start/Finish Checkered Strip di atas aspal (z=0 relatif ke center (0,90)) */}
      {[-3.2, -1.6, 0, 1.6, 3.2].map((sz, i) => (
        <mesh
          key={`sf_${i}`}
          position={[0, 0.052, sz]}
          rotation={[-Math.PI / 2, 0, 0]}
          material={i % 2 === 0 ? whiteMat : darkMetalMat}
        >
          <planeGeometry args={[1.1, 1.4]} />
        </mesh>
      ))}

      {/* Gantry Start / Finish Melintasi Jalan (Tiang berada di luar aspal pada z = ±5.0) */}
      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider args={[0.35, 2.5, 0.35]} position={[0, 2.5, -5.0]} />
        <CuboidCollider args={[0.35, 2.5, 0.35]} position={[0, 2.5, 5.0]} />
        <mesh position={[0, 2.6, -5.0]} material={darkMetalMat} castShadow={shadows}>
          <boxGeometry args={[0.45, 5.2, 0.45]} />
        </mesh>
        <mesh position={[0, 2.6, 5.0]} material={darkMetalMat} castShadow={shadows}>
          <boxGeometry args={[0.45, 5.2, 0.45]} />
        </mesh>
      </RigidBody>
      <mesh position={[0, 4.95, 0]} material={redMat} castShadow={shadows}>
        <boxGeometry args={[0.7, 0.95, 10.6]} />
      </mesh>
      <mesh position={[0, 5.5, 0]} material={lampMat}>
        <boxGeometry args={[0.3, 0.16, 8.8]} />
      </mesh>
      <Text
        position={[-0.4, 5.05, 0]}
        rotation={[0, -Math.PI / 2, 0]}
        fontSize={0.44}
        color="#ffffff"
        anchorX="center"
        anchorY="middle"
      >
        {`START / FINIS · ${title.toUpperCase()}`}
      </Text>
      <Text
        position={[0.4, 5.05, 0]}
        rotation={[0, Math.PI / 2, 0]}
        fontSize={0.44}
        color="#ffffff"
        anchorX="center"
        anchorY="middle"
      >
        {`START / FINIS · ${title.toUpperCase()}`}
      </Text>

      {/* Loket Pendaftaran Pembalap di Tepi Selatan Jalan (relatif z = +7.5 => world z = 97.5) */}
      <group position={[0, 0, 7.5]}>
        <RigidBody type="fixed" colliders={false}>
          <CuboidCollider args={[1.6, 1.3, 0.3]} position={[0, 1.3, 0]} />
          <mesh position={[-1.4, 1.35, 0]} material={darkMetalMat}>
            <cylinderGeometry args={[0.07, 0.08, 2.7, 6]} />
          </mesh>
          <mesh position={[1.4, 1.35, 0]} material={darkMetalMat}>
            <cylinderGeometry args={[0.07, 0.08, 2.7, 6]} />
          </mesh>
          <mesh position={[0, 2.45, 0]} material={redMat} castShadow={shadows}>
            <boxGeometry args={[3.4, 1.05, 0.24]} />
          </mesh>
        </RigidBody>
        <Text position={[0, 2.62, -0.14]} rotation={[0, Math.PI, 0]} fontSize={0.28} color="#ffffff" anchorX="center">
          {title.toUpperCase()}
        </Text>
        <Text position={[0, 2.26, -0.14]} rotation={[0, Math.PI, 0]} fontSize={0.18} color="#fef08a" anchorX="center">
          {subtitle}
        </Text>
      </group>

      {/* Paddock & Tribun Mini di Selatan (relatif z = +13.5 => world z = 103.5) */}
      <group position={[0, 0, 13.5]}>
        <RigidBody type="fixed" colliders={false}>
          <CuboidCollider args={[5.5, 1.5, 2.2]} position={[0, 1.5, 0]} />
          <mesh position={[0, 0.12, 0]} material={pavingMat} receiveShadow>
            <boxGeometry args={[12, 0.24, 5.2]} />
          </mesh>
          <mesh position={[0, 1.55, 0.7]} material={darkMetalMat} castShadow={shadows}>
            <boxGeometry args={[10.4, 2.6, 3.0]} />
          </mesh>
          <mesh position={[0, 3.05, 0]} material={paddockRoofMat} castShadow={shadows}>
            <boxGeometry args={[11.2, 0.35, 4.6]} />
          </mesh>
        </RigidBody>
      </group>
    </group>
  );
});
