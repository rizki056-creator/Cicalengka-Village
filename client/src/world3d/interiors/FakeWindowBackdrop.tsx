import React, { useMemo } from 'react';
import type { InteriorWindowSpec } from '../../types/game';

interface FakeWindowBackdropProps {
  spec: InteriorWindowSpec;
  roomWidth: number;
  roomDepth: number;
  gameHour: number;
  trimColor?: string;
}

function getWindowSkyPalette(gameHour: number): {
  upper: string;
  lower: string;
  hill: string;
  tree: string;
  paneTint: string;
  glowIntensity: number;
} {
  if (gameHour >= 5 && gameHour < 7.5) {
    return {
      upper: '#7C9CC4',
      lower: '#F4B082',
      hill: '#528D49',
      tree: '#3E6F42',
      paneTint: '#FFEAD2',
      glowIntensity: 0.45,
    };
  }
  if (gameHour >= 7.5 && gameHour < 16.8) {
    return {
      upper: '#6DBBE8',
      lower: '#CFEFFF',
      hill: '#528D49',
      tree: '#69AD3B',
      paneTint: '#E8F7FF',
      glowIntensity: 0.65,
    };
  }
  if (gameHour >= 16.8 && gameHour < 19) {
    return {
      upper: '#5F5F99',
      lower: '#F29C6B',
      hill: '#405B45',
      tree: '#334C38',
      paneTint: '#FFD2B3',
      glowIntensity: 0.4,
    };
  }
  return {
    upper: '#141D38',
    lower: '#253359',
    hill: '#1B2842',
    tree: '#162038',
    paneTint: '#8FA8D6',
    glowIntensity: 0.2,
  };
}

/**
 * Menampilkan kaca jendela interior berisi gradien waktu siang/sore/malam & siluet pohon sederhana
 * di dalam kotak bingkai tertutup sehingga dunia luar tidak pernah terekspos.
 */
export const FakeWindowBackdrop: React.FC<FakeWindowBackdropProps> = ({
  spec,
  roomWidth,
  roomDepth,
  gameHour,
  trimColor = '#744A2D',
}) => {
  const palette = useMemo(() => getWindowSkyPalette(gameHour), [gameHour]);
  const centerY = spec.y ?? 1.85;
  const w = spec.width;
  const h = spec.height;
  const inset = 0.04;

  const transform = useMemo<{
    pos: [number, number, number];
    rotY: number;
  }>(() => {
    const halfW = roomWidth / 2;
    const halfD = roomDepth / 2;
    if (spec.wall === 'north') {
      return { pos: [spec.offset, centerY, -halfD + inset], rotY: 0 };
    }
    if (spec.wall === 'west') {
      return { pos: [-halfW + inset, centerY, spec.offset], rotY: Math.PI / 2 };
    }
    return { pos: [halfW - inset, centerY, spec.offset], rotY: -Math.PI / 2 };
  }, [centerY, roomDepth, roomWidth, spec.offset, spec.wall]);

  return (
    <group position={transform.pos} rotation={[0, transform.rotY, 0]}>
      {/* Lapisan gradien langit bagian atas */}
      <mesh position={[0, h * 0.22, 0.005]}>
        <planeGeometry args={[w - 0.12, h * 0.56]} />
        <meshBasicMaterial color={palette.upper} />
      </mesh>

      {/* Lapisan gradien horizon bagian bawah */}
      <mesh position={[0, -h * 0.22, 0.006]}>
        <planeGeometry args={[w - 0.12, h * 0.48]} />
        <meshBasicMaterial color={palette.lower} />
      </mesh>

      {/* Siluet perbukitan & pepohonan palsu di balik jendela */}
      <mesh position={[0, -h * 0.28, 0.012]}>
        <planeGeometry args={[w - 0.14, h * 0.28]} />
        <meshBasicMaterial color={palette.hill} />
      </mesh>
      <mesh position={[-w * 0.25, -h * 0.12, 0.016]}>
        <circleGeometry args={[Math.min(w, h) * 0.19, 8]} />
        <meshBasicMaterial color={palette.tree} />
      </mesh>
      <mesh position={[w * 0.24, -h * 0.15, 0.016]}>
        <circleGeometry args={[Math.min(w, h) * 0.16, 8]} />
        <meshBasicMaterial color={palette.tree} />
      </mesh>

      {/* Panel kaca semi-transparan yang memberi pantulan cahaya lembut */}
      <mesh position={[0, 0, 0.025]}>
        <planeGeometry args={[w - 0.08, h - 0.08]} />
        <meshStandardMaterial
          color={palette.paneTint}
          emissive={palette.lower}
          emissiveIntensity={palette.glowIntensity * 0.35}
          transparent
          opacity={0.28}
          roughness={0.2}
        />
      </mesh>

      {/* Bingkai keliling & kisi jendela */}
      <mesh position={[0, h / 2 - 0.04, 0.035]}>
        <boxGeometry args={[w + 0.08, 0.08, 0.07]} />
        <meshStandardMaterial color={trimColor} roughness={0.78} />
      </mesh>
      <mesh position={[0, -h / 2 + 0.04, 0.035]}>
        <boxGeometry args={[w + 0.12, 0.09, 0.11]} />
        <meshStandardMaterial color={trimColor} roughness={0.78} />
      </mesh>
      <mesh position={[-w / 2 + 0.04, 0, 0.035]}>
        <boxGeometry args={[0.08, h, 0.07]} />
        <meshStandardMaterial color={trimColor} roughness={0.78} />
      </mesh>
      <mesh position={[w / 2 - 0.04, 0, 0.035]}>
        <boxGeometry args={[0.08, h, 0.07]} />
        <meshStandardMaterial color={trimColor} roughness={0.78} />
      </mesh>
      <mesh position={[0, 0, 0.035]}>
        <boxGeometry args={[0.045, h - 0.08, 0.05]} />
        <meshStandardMaterial color={trimColor} roughness={0.78} />
      </mesh>
    </group>
  );
};
