import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { LOGIN_CONFIG } from '../../config/loginConfig';
import { BuildingKontrakan } from '../../world3d/assets/BuildingKontrakan';
import { BuildingMasjid } from '../../world3d/assets/BuildingMasjid';
import { BuildingPasar } from '../../world3d/assets/BuildingPasar';
import { BuildingSekolah } from '../../world3d/assets/BuildingSekolah';
import { BuildingStation } from '../../world3d/assets/BuildingStation';
import { BuildingWarung } from '../../world3d/assets/BuildingWarung';
import { PropRailTrack } from '../../world3d/assets/PropRailTrack';
import { VehicleAngkot } from '../../world3d/assets/VehicleAngkot';
import { VehicleOjol } from '../../world3d/assets/VehicleOjol';
import { VehicleTrain } from '../../world3d/assets/VehicleTrain';
import {
  getLampMaterial,
  getPaletteMaterial,
  type PaletteToken,
} from '../../world3d/assets/paletteMaterials';
import {
  detectIsSoftwareWebGL,
  PERFORMANCE_THRESHOLDS,
} from '../../world3d/performanceConfig';

interface LoginScene3DProps {
  paused?: boolean;
  reducedMotion?: boolean;
  onLowFpsDowngrade?: () => void;
  onPhaseChange?: (isNight: boolean) => void;
}

const SKY_DAWN = new THREE.Color('#B5D2E8');
const SKY_DAY = new THREE.Color('#4AB8F2');
const SKY_DUSK = new THREE.Color('#8F73AD');
const SKY_NIGHT = new THREE.Color('#161E38');

const FOG_DAWN = new THREE.Color('#EFE2DB');
const FOG_DAY = new THREE.Color('#C9E8FA');
const FOG_DUSK = new THREE.Color('#F7A664');
const FOG_NIGHT = new THREE.Color('#222C4D');

const _skyCol = new THREE.Color();
const _fogCol = new THREE.Color();
const _lookTarget = new THREE.Vector3(0, 2.2, -5);

const DIORAMA_TREES: Array<{ x: number; z: number; s: number }> = [
  { x: -30, z: -26, s: 1.0 },
  { x: -24, z: -18, s: 0.9 },
  { x: -34, z: 8, s: 1.1 },
  { x: -22, z: 24, s: 1.05 },
  { x: 16, z: 24, s: 1.0 },
  { x: 30, z: 20, s: 1.15 },
  { x: 32, z: -24, s: 0.95 },
  { x: 18, z: -26, s: 0.85 },
  { x: -6, z: 22, s: 0.9 },
  { x: 8, z: 22, s: 0.95 },
];

const DIORAMA_CLOUDS: Array<{ pos: [number, number, number]; scale: number; speed: number }> = [
  { pos: [-46, 26, -54], scale: 1.2, speed: 0.65 },
  { pos: [-8, 30, -64], scale: 1.45, speed: 0.48 },
  { pos: [34, 27, -56], scale: 1.25, speed: 0.56 },
  { pos: [62, 24, -36], scale: 1.1, speed: 0.42 },
];

const DIORAMA_HILLS: Array<{ pos: [number, number, number]; r: number; h: number }> = [
  { pos: [-66, 6, -58], r: 24, h: 14 },
  { pos: [-28, 8, -68], r: 28, h: 17 },
  { pos: [22, 11, -74], r: 34, h: 24 },
  { pos: [66, 7, -56], r: 26, h: 16 },
  { pos: [-70, 5, 34], r: 24, h: 13 },
  { pos: [68, 6, 36], r: 26, h: 15 },
];

const DIORAMA_LAMPS: Array<[number, number, number]> = [
  [-9, 0, -1],
  [9, 0, -1],
  [-9, 0, 15],
  [9, 0, 15],
  [-11, 0, -24],
  [11, 0, -24],
];

const PKL_UMBRELLAS: Array<{ x: number; z: number; token: PaletteToken }> = [
  { x: -5.8, z: 3.0, token: 'tarp_blue' },
  { x: -2.4, z: 2.8, token: 'tarp_red' },
  { x: 2.6, z: 2.8, token: 'tarp_yellow' },
  { x: 5.8, z: 3.2, token: 'tarp_blue' },
];

const DioramaInnerScene: React.FC<{
  reducedMotion: boolean;
  onLowFpsDowngrade?: () => void;
  onPhaseChange?: (isNight: boolean) => void;
}> = ({ reducedMotion, onLowFpsDowngrade, onPhaseChange }) => {
  const { camera, scene } = useThree();
  const [isNight, setIsNight] = useState(false);
  const isNightRef = useRef(false);
  const pointerRef = useRef({ x: 0, y: 0 });
  const elapsedRef = useRef(0);
  const fpsAccumRef = useRef({ frames: 0, elapsedMs: 0, warmedUp: false, triggered: false });

  const dirLightRef = useRef<THREE.DirectionalLight>(null);
  const hemiLightRef = useRef<THREE.HemisphereLight>(null);
  const ambientLightRef = useRef<THREE.AmbientLight>(null);
  const trainGroupRef = useRef<THREE.Group>(null);
  const angkotRef = useRef<THREE.Group>(null);
  const ojolRef = useRef<THREE.Group>(null);
  const kiteRef = useRef<THREE.Group>(null);
  const cloudRefs = useRef<(THREE.Group | null)[]>([]);
  const smokeRefs = useRef<(THREE.Mesh | null)[]>([]);
  const birdRefs = useRef<(THREE.Mesh | null)[]>([]);

  const grassMat = getPaletteMaterial('grass_main');
  const hillMat = getPaletteMaterial('grass_hill', { flatShading: true });
  const earthMat = getPaletteMaterial('earth_clay');
  const roadMat = getPaletteMaterial('road_asphalt');
  const pavingMat = getPaletteMaterial('paving_stone');
  const paddyMat = getPaletteMaterial('paddy_lime');
  const waterMat = getPaletteMaterial('water_clear');
  const woodMat = getPaletteMaterial('wood_warm');
  const barkMat = getPaletteMaterial('wood_dark');
  const foliageMat = getPaletteMaterial('foliage_bright', { flatShading: true });
  const roofMat = getPaletteMaterial('roof_terracotta');
  const kiteMat = getPaletteMaterial('tarp_red');
  const tailMat = getPaletteMaterial('tarp_yellow');
  const lampMat = getLampMaterial(isNight);
  const cloudMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#FAF6F0',
        roughness: 0.92,
        metalness: 0,
        flatShading: true,
      }),
    []
  );
  const smokeMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#F4EFE8',
        transparent: true,
        opacity: 0.52,
        roughness: 1,
      }),
    []
  );
  const birdMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#334155',
        roughness: 0.8,
        flatShading: true,
      }),
    []
  );
  const fog = useMemo(() => new THREE.Fog('#C9E8FA', 55, 165), []);

  useEffect(() => {
    scene.fog = fog;
    return () => {
      scene.fog = null;
    };
  }, [fog, scene]);

  useEffect(() => {
    if (reducedMotion || typeof window === 'undefined') return;
    const onPointerMove = (e: PointerEvent) => {
      const nx = (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
      const ny = (e.clientY / Math.max(1, window.innerHeight)) * 2 - 1;
      pointerRef.current.x = THREE.MathUtils.clamp(nx, -1, 1);
      pointerRef.current.y = THREE.MathUtils.clamp(ny, -1, 1);
    };
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    return () => window.removeEventListener('pointermove', onPointerMove);
  }, [reducedMotion]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.06);
    elapsedRef.current += dt;
    const t = elapsedRef.current;

    // Monitor FPS ringan untuk otomatis turun ke 2D fallback pada perangkat lambat
    if (!reducedMotion && onLowFpsDowngrade && !fpsAccumRef.current.triggered) {
      const acc = fpsAccumRef.current;
      if (!acc.warmedUp && t >= 1.2) {
        acc.warmedUp = true;
        acc.frames = 0;
        acc.elapsedMs = 0;
      } else if (acc.warmedUp) {
        acc.frames += 1;
        acc.elapsedMs += delta * 1000;
        if (acc.elapsedMs >= LOGIN_CONFIG.scene.lowFpsSampleWindowMs) {
          const avgFps = (acc.frames * 1000) / Math.max(1, acc.elapsedMs);
          if (avgFps < LOGIN_CONFIG.scene.lowFpsThreshold) {
            acc.triggered = true;
            onLowFpsDowngrade();
            return;
          }
          acc.frames = 0;
          acc.elapsedMs = 0;
        }
      }
    }

    // Pertahankan suasana siang cerah terus pada layar login
    const cycleSec = Math.max(24, LOGIN_CONFIG.scene.cycleDurationSec);
    const currentHour = reducedMotion
      ? 11.5
      : 10.5 + (Math.sin((t / cycleSec) * Math.PI * 2) * 0.5 + 0.5) * 3.0;
    const dayProgress = currentHour / 24;
    const sunAngle = (dayProgress - 0.25) * Math.PI * 2;
    const elevation = Math.sin(sunAngle);
    const sunX = Math.cos(sunAngle);
    const nightNow = false;

    if (nightNow !== isNightRef.current) {
      isNightRef.current = nightNow;
      setIsNight(nightNow);
      onPhaseChange?.(nightNow);
    }

    const nightFactor = THREE.MathUtils.clamp((0.06 - elevation) / 0.28, 0, 1);
    const horizonSky = sunX >= 0 ? SKY_DAWN : SKY_DUSK;
    const horizonFog = sunX >= 0 ? FOG_DAWN : FOG_DUSK;

    if (elevation > 0.28) {
      _skyCol.copy(SKY_DAY);
      _fogCol.copy(FOG_DAY);
    } else if (elevation > -0.06) {
      const ratio = THREE.MathUtils.clamp((elevation + 0.06) / 0.34, 0, 1);
      _skyCol.lerpColors(horizonSky, SKY_DAY, ratio);
      _fogCol.lerpColors(horizonFog, FOG_DAY, ratio);
    } else {
      const ratio = THREE.MathUtils.clamp((elevation + 0.32) / 0.26, 0, 1);
      _skyCol.lerpColors(SKY_NIGHT, horizonSky, ratio);
      _fogCol.lerpColors(FOG_NIGHT, horizonFog, ratio);
    }
    scene.background = _skyCol;
    fog.color.copy(_fogCol);

    if (dirLightRef.current) {
      dirLightRef.current.intensity = nightNow
        ? 0.55
        : THREE.MathUtils.lerp(0.85, 1.55, Math.max(0, elevation));
      dirLightRef.current.color.set(nightNow ? '#8AA4D6' : elevation < 0.24 ? '#FFBA7A' : '#FFF5DC');
    }
    if (hemiLightRef.current) {
      hemiLightRef.current.intensity = nightNow ? 0.5 : 0.78;
    }
    if (ambientLightRef.current) {
      ambientLightRef.current.intensity = THREE.MathUtils.lerp(0.28, 0.52, nightFactor);
    }

    // Kamera orbit lembut mengelilingi diorama
    const baseAngle = 0.55 + (reducedMotion ? 0 : t * LOGIN_CONFIG.scene.cameraOrbitSpeed);
    const orbitRadius = LOGIN_CONFIG.scene.cameraOrbitRadius;
    const camHeight =
      LOGIN_CONFIG.scene.cameraHeight +
      (reducedMotion ? 0 : Math.sin(t * 0.25) * 1.6 - pointerRef.current.y * 1.8);
    const parallaxYaw = reducedMotion ? 0 : pointerRef.current.x * 0.08;
    const camAngle = baseAngle + parallaxYaw;

    camera.position.set(
      Math.sin(camAngle) * orbitRadius,
      camHeight,
      Math.cos(camAngle) * orbitRadius - 4
    );
    camera.lookAt(_lookTarget);

    if (reducedMotion) return;

    // Animasi kereta melintas di jalur rel stasiun
    if (trainGroupRef.current) {
      const trainCycle = ((t * 11) % 160) - 80;
      trainGroupRef.current.position.x = trainCycle;
    }

    // Animasi angkot & ojol melintas lembut di jalan raya
    if (angkotRef.current) {
      angkotRef.current.position.x = ((t * 5.2) % 92) - 46;
    }
    if (ojolRef.current) {
      ojolRef.current.position.x = 46 - ((t * 6.8 + 30) % 92);
    }

    // Awan bergerak perlahan
    for (let i = 0; i < DIORAMA_CLOUDS.length; i++) {
      const grp = cloudRefs.current[i];
      if (grp) {
        grp.position.x += DIORAMA_CLOUDS[i].speed * dt;
        if (grp.position.x > 85) grp.position.x = -85;
      }
    }

    // Asap dapur warung mengepul ke atas
    for (let i = 0; i < smokeRefs.current.length; i++) {
      const puff = smokeRefs.current[i];
      if (puff) {
        const phase = (t * 0.55 + i * 0.25) % 1;
        puff.position.y = 4.6 + phase * 4.2;
        puff.position.x = -16.8 + Math.sin(t * 1.4 + i) * 0.45;
        const s = 0.28 + phase * 0.65;
        puff.scale.set(s, s, s);
      }
    }

    // Burung kecil & layang-layang melayang di atas alun-alun & sawah
    for (let i = 0; i < birdRefs.current.length; i++) {
      const b = birdRefs.current[i];
      if (b) {
        const ang = t * (0.45 + i * 0.08) + i * 1.7;
        b.position.x = Math.cos(ang) * (16 + i * 3);
        b.position.z = 6 + Math.sin(ang) * (12 + i * 2);
        b.position.y = 13.5 + Math.sin(t * 2.2 + i) * 0.6;
        b.rotation.y = -ang;
      }
    }
    if (kiteRef.current) {
      kiteRef.current.position.y = 14.2 + Math.sin(t * 1.6) * 0.9;
      kiteRef.current.position.x = 12 + Math.cos(t * 0.9) * 1.4;
      kiteRef.current.rotation.z = Math.sin(t * 2.1) * 0.2;
    }
  });

  return (
    <>
      <ambientLight ref={ambientLightRef} color="#DCE6F7" intensity={0.3} />
      <hemisphereLight ref={hemiLightRef} args={['#B5E2FA', '#7D9B5E', 0.76]} />
      <directionalLight ref={dirLightRef} position={[-36, 44, 24]} intensity={1.35} />

      {/* Awan rendah tropis */}
      {DIORAMA_CLOUDS.map((cloud, idx) => (
        <group
          key={idx}
          ref={(el) => {
            cloudRefs.current[idx] = el;
          }}
          position={cloud.pos}
          scale={cloud.scale}
        >
          <mesh material={cloudMat}>
            <icosahedronGeometry args={[2.6, 1]} />
          </mesh>
          <mesh position={[-2.1, -0.4, 0.2]} material={cloudMat}>
            <icosahedronGeometry args={[1.9, 1]} />
          </mesh>
          <mesh position={[2.2, -0.35, -0.15]} material={cloudMat}>
            <icosahedronGeometry args={[2.0, 1]} />
          </mesh>
        </group>
      ))}

      {/* Lempengan tanah diorama & perbukitan Cicalengka */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, -4]} material={grassMat}>
        <planeGeometry args={[124, 118]} />
      </mesh>
      <mesh position={[0, -3.55, -4]} material={earthMat}>
        <boxGeometry args={[124, 7, 118]} />
      </mesh>
      {DIORAMA_HILLS.map((h, idx) => (
        <mesh key={idx} position={h.pos} material={hillMat}>
          <coneGeometry args={[h.r, h.h, 7]} />
        </mesh>
      ))}

      {/* Jalan utama & trotoar diorama */}
      <mesh position={[0, 0.025, -4]} rotation={[-Math.PI / 2, 0, 0]} material={roadMat}>
        <planeGeometry args={[102, 7.5]} />
      </mesh>
      <mesh position={[0, 0.022, -20]} rotation={[-Math.PI / 2, 0, 0]} material={roadMat}>
        <planeGeometry args={[92, 5.5]} />
      </mesh>
      <mesh position={[0, 0.02, -6]} rotation={[-Math.PI / 2, 0, 0]} material={roadMat}>
        <planeGeometry args={[6.5, 58]} />
      </mesh>

      {/* Hamparan sawah timur */}
      <group position={[36, 0.03, 18]}>
        <mesh rotation={[-Math.PI / 2, 0, 0]} material={earthMat}>
          <planeGeometry args={[18, 28]} />
        </mesh>
        {[-8, 0, 8].map((sz, idx) => (
          <mesh key={idx} position={[0, 0.03, sz]} rotation={[-Math.PI / 2, 0, 0]} material={paddyMat}>
            <planeGeometry args={[15, 6.4]} />
          </mesh>
        ))}
        <mesh position={[-8.2, 0.04, 0]} rotation={[-Math.PI / 2, 0, 0]} material={waterMat}>
          <planeGeometry args={[1.1, 26]} />
        </mesh>
      </group>

      {/* Alun-Alun Cicalengka + Pohon Beringin + Pendopo + PKL */}
      <group position={[0, 0, 8]}>
        <mesh position={[0, 0.03, 0]} rotation={[-Math.PI / 2, 0, 0]} material={pavingMat}>
          <planeGeometry args={[18, 14]} />
        </mesh>
        <mesh position={[0, 0.04, 0]} rotation={[-Math.PI / 2, 0, 0]} material={grassMat}>
          <planeGeometry args={[14, 10]} />
        </mesh>
        {/* Beringin Alun-Alun */}
        <mesh position={[0, 0.35, 0]} material={pavingMat}>
          <cylinderGeometry args={[2.6, 2.8, 0.7, 10]} />
        </mesh>
        <mesh position={[0, 2.2, 0]} material={barkMat}>
          <cylinderGeometry args={[0.75, 1.15, 3.4, 7]} />
        </mesh>
        <mesh position={[0, 5.1, 0]} material={foliageMat}>
          <dodecahedronGeometry args={[3.1, 0]} />
        </mesh>
        <mesh position={[-1.9, 4.5, 0.8]} material={foliageMat}>
          <dodecahedronGeometry args={[1.9, 0]} />
        </mesh>
        <mesh position={[1.9, 4.6, -0.8]} material={foliageMat}>
          <dodecahedronGeometry args={[2.0, 0]} />
        </mesh>
        {/* Pendopo */}
        <group position={[-5.4, 0, 3.6]}>
          <mesh position={[0, 0.16, 0]} material={pavingMat}>
            <boxGeometry args={[3.8, 0.32, 3.8]} />
          </mesh>
          {[
            [-1.5, -1.5],
            [1.5, -1.5],
            [-1.5, 1.5],
            [1.5, 1.5],
          ].map(([px, pz], idx) => (
            <mesh key={idx} position={[px, 1.3, pz]} material={woodMat}>
              <boxGeometry args={[0.2, 2.1, 0.2]} />
            </mesh>
          ))}
          <mesh position={[0, 2.95, 0]} rotation={[0, Math.PI / 4, 0]} material={roofMat}>
            <coneGeometry args={[3.3, 1.45, 4]} />
          </mesh>
          <mesh position={[0, 2.15, 0]} material={lampMat}>
            <sphereGeometry args={[0.16, 6, 6]} />
          </mesh>
        </group>
        {/* Payung PKL */}
        {PKL_UMBRELLAS.map((u, idx) => (
          <group key={idx} position={[u.x, 0, u.z]}>
            <mesh position={[0, 0.42, 0]} material={woodMat}>
              <boxGeometry args={[1.15, 0.84, 0.85]} />
            </mesh>
            <mesh position={[0, 1.25, 0]} material={woodMat}>
              <cylinderGeometry args={[0.05, 0.05, 2.0, 6]} />
            </mesh>
            <mesh position={[0, 2.15, 0]} material={getPaletteMaterial(u.token)}>
              <coneGeometry args={[1.25, 0.65, 6]} />
            </mesh>
          </group>
        ))}
      </group>

      {/* Rel Ganda & Stasiun Cicalengka + Kereta Melintas */}
      <group position={[0, 0, -34]}>
        <PropRailTrack length={120} doubleTrack crossingX={30} quality="low" isNight={isNight} />
      </group>
      <group position={[0, 0, -28.5]}>
        <BuildingStation title="STASIUN CICALENGKA" subtitle="+689m · DAOP 2" quality="low" isNight={isNight} />
      </group>
      <group ref={trainGroupRef} position={[-60, 0.24, -34]}>
        <VehicleTrain quality="low" isNight={isNight} />
      </group>

      {/* Bangunan Kota Ikonik */}
      <group position={[-17, 0, -14]}>
        <BuildingWarung title="WARUNG TEH NENG" subtitle="MAKANAN & MINUMAN" quality="low" isNight={isNight} />
      </group>
      {/* Kepulan asap dapur warung */}
      {[0, 1, 2, 3].map((idx) => (
        <mesh
          key={idx}
          ref={(el) => {
            smokeRefs.current[idx] = el;
          }}
          position={[-16.8, 4.8 + idx * 0.9, -15]}
          material={smokeMat}
        >
          <icosahedronGeometry args={[0.5, 0]} />
        </mesh>
      ))}

      <group position={[22, 0, -14]}>
        <BuildingPasar title="PASAR CICALENGKA" subtitle="SEGAR & TRADISIONAL" quality="low" isNight={isNight} />
      </group>
      <group position={[22, 0, 12]}>
        <BuildingMasjid title="MASJID AGUNG" subtitle="CICALENGKA" compact quality="low" isNight={isNight} />
      </group>
      <group position={[-28, 0, -2]} rotation={[0, Math.PI / 2, 0]}>
        <BuildingSekolah compact quality="low" isNight={isNight} />
      </group>
      <group position={[-21, 0, 18]}>
        <BuildingKontrakan quality="low" isNight={isNight} wallColor="#7ECBA1" />
      </group>
      <group position={[-10, 0, 22]}>
        <BuildingKontrakan quality="low" isNight={isNight} wallColor="#F2CB6E" />
      </group>

      {/* Kendaraan hidup di jalan raya */}
      <group ref={angkotRef} position={[-20, 0, -5.5]} rotation={[0, Math.PI / 2, 0]}>
        <VehicleAngkot quality="low" isNight={isNight} />
      </group>
      <group ref={ojolRef} position={[22, 0, -2.5]} rotation={[0, -Math.PI / 2, 0]}>
        <VehicleOjol quality="low" isNight={isNight} />
      </group>

      {/* Pohon kampung low-poly ringan */}
      {DIORAMA_TREES.map((tr, idx) => (
        <group key={idx} position={[tr.x, 0, tr.z]} scale={tr.s}>
          <mesh position={[0, 1.1, 0]} material={barkMat}>
            <cylinderGeometry args={[0.2, 0.34, 2.2, 6]} />
          </mesh>
          <mesh position={[0, 2.9, 0]} material={foliageMat}>
            <dodecahedronGeometry args={[1.5, 0]} />
          </mesh>
          <mesh position={[0.2, 4.0, 0.1]} material={foliageMat}>
            <dodecahedronGeometry args={[1.15, 0]} />
          </mesh>
        </group>
      ))}

      {/* Lampu Jalan Menyala Hangat Saat Senja/Malam */}
      {DIORAMA_LAMPS.map(([lx, ly, lz], idx) => (
        <group key={idx} position={[lx, ly, lz]}>
          <mesh position={[0, 2.0, 0]} material={barkMat}>
            <cylinderGeometry args={[0.08, 0.12, 4.0, 6]} />
          </mesh>
          <mesh position={[0, 4.1, 0]} material={lampMat}>
            <sphereGeometry args={[0.22, 6, 6]} />
          </mesh>
        </group>
      ))}

      {/* Burung & layang-layang tropis */}
      {[0, 1, 2].map((idx) => (
        <mesh
          key={idx}
          ref={(el) => {
            birdRefs.current[idx] = el;
          }}
          position={[idx * 5 - 5, 14, 6]}
          material={birdMat}
        >
          <boxGeometry args={[0.65, 0.08, 0.25]} />
        </mesh>
      ))}
      <group ref={kiteRef} position={[12, 14.5, 10]} rotation={[0.4, 0.3, 0]}>
        <mesh rotation={[0, 0, Math.PI / 4]} material={kiteMat}>
          <boxGeometry args={[0.9, 0.9, 0.05]} />
        </mesh>
        <mesh position={[0, -0.9, 0]} material={tailMat}>
          <boxGeometry args={[0.1, 0.9, 0.04]} />
        </mesh>
      </group>
    </>
  );
};

export const LoginScene3D: React.FC<LoginScene3DProps> = ({
  paused = false,
  reducedMotion = false,
  onLowFpsDowngrade,
  onPhaseChange,
}) => {
  const isSoftwareGl = useMemo(() => detectIsSoftwareWebGL(), []);
  const dpr: [number, number] = isSoftwareGl
    ? PERFORMANCE_THRESHOLDS.softwareGlDpr
    : [0.85, 1.35];

  return (
    <div aria-hidden="true" className="absolute inset-0 overflow-hidden select-none">
      <Canvas
        shadows={false}
        dpr={dpr}
        frameloop={paused ? 'never' : 'always'}
        camera={{ position: [30, 23, 38], fov: 46, near: 0.5, far: 260 }}
        gl={{
          antialias: !isSoftwareGl,
          powerPreference: 'default',
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.06,
        }}
        className="h-full w-full"
      >
        <DioramaInnerScene
          reducedMotion={reducedMotion}
          onLowFpsDowngrade={onLowFpsDowngrade}
          onPhaseChange={onPhaseChange}
        />
      </Canvas>
      {/* Vignette terarah agar keterbacaan teks & kartu tetap WCAG AA tanpa menggelapkan diorama tengah */}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#070E16]/85 via-[#070E16]/20 to-[#070E16]/35 lg:bg-gradient-to-r lg:from-[#070E16]/75 lg:via-[#070E16]/15 lg:to-[#070E16]/45" />
      <div className="pointer-events-none hidden lg:block absolute inset-x-0 bottom-0 h-52 bg-gradient-to-t from-[#070E16]/85 via-[#070E16]/30 to-transparent" />
    </div>
  );
};

export default LoginScene3D;
