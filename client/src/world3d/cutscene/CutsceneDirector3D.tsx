import React, { useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { GraphicsQuality } from '../../types/game';
import { CharacterLowPoly } from '../assets/CharacterLowPoly';
import { VehicleTrain } from '../assets/VehicleTrain';
import type { CutsceneCameraTarget } from '../camera/CameraRig';
import { CUTSCENE_SETTINGS, getCutsceneDef } from './cutsceneConfig';
import { evaluateCutsceneFrame } from './cutsceneEngine';
import type { CutsceneId, CutsceneLocale } from './cutsceneTypes';

export interface CutsceneDirector3DProps {
  cutsceneId: CutsceneId;
  elapsedSecRef: React.MutableRefObject<number>;
  locale: CutsceneLocale;
  quality: GraphicsQuality;
  isNight: boolean;
  reducedMotion?: boolean;
  cutsceneTargetRef: React.MutableRefObject<CutsceneCameraTarget | null>;
  cutsceneHourRef: React.MutableRefObject<number | null>;
  onLowFpsDetected?: () => void;
}

const SMOKE_PUFFS = [
  { phase: 0.0, offsetX: -0.25, radius: 0.24 },
  { phase: 0.34, offsetX: 0.14, radius: 0.3 },
  { phase: 0.68, offsetX: -0.08, radius: 0.27 },
];

const SMOKE_MAT = new THREE.MeshStandardMaterial({
  color: '#F8FAFC',
  roughness: 0.95,
  transparent: true,
  opacity: 0.62,
});

export const CutsceneDirector3D: React.FC<CutsceneDirector3DProps> = ({
  cutsceneId,
  elapsedSecRef,
  locale,
  quality,
  isNight,
  reducedMotion = false,
  cutsceneTargetRef,
  cutsceneHourRef,
  onLowFpsDetected,
}) => {
  const def = useMemo(() => getCutsceneDef(cutsceneId), [cutsceneId]);
  const trainGroupRef = useRef<THREE.Group>(null);
  const travelerGroupRef = useRef<THREE.Group>(null);
  const smokeGroupRef = useRef<THREE.Group>(null);
  const smokePuffRefs = useRef<(THREE.Mesh | null)[]>([]);
  const [travelerAnim, setTravelerAnim] = useState<'idle' | 'walk'>('idle');
  const travelerAnimRef = useRef<'idle' | 'walk'>('idle');
  const fpsFramesRef = useRef(0);
  const fpsAccumRef = useRef(0);
  const lowFpsReportedRef = useRef(false);
  const smokeClockRef = useRef(0);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.1);
    const frame = evaluateCutsceneFrame(def, elapsedSecRef.current, locale, {
      reducedMotion,
    });

    cutsceneTargetRef.current = {
      kind: 'intro',
      camPos: frame.camPos,
      lookAt: frame.lookAt,
      fov: frame.fov,
      snap: frame.snapCamera,
    };
    cutsceneHourRef.current = frame.timeOfDayHour;

    if (trainGroupRef.current) {
      trainGroupRef.current.visible = frame.trainVisible;
      trainGroupRef.current.position.set(frame.trainX, 0.24, frame.trainZ);
    }

    if (travelerGroupRef.current) {
      travelerGroupRef.current.visible = frame.travelerVisible;
      travelerGroupRef.current.position.set(
        frame.travelerPos.x,
        frame.travelerPos.y,
        frame.travelerPos.z
      );
      travelerGroupRef.current.rotation.y = frame.travelerRotY;
    }

    if (travelerAnimRef.current !== frame.travelerAnim) {
      travelerAnimRef.current = frame.travelerAnim;
      setTravelerAnim(frame.travelerAnim);
    }

    if (smokeGroupRef.current) {
      smokeGroupRef.current.visible = frame.warungSmokeVisible;
      if (frame.warungSmokeVisible && !reducedMotion) {
        smokeClockRef.current += dt * 0.6;
        SMOKE_PUFFS.forEach((puff, idx) => {
          const mesh = smokePuffRefs.current[idx];
          if (!mesh) return;
          const p = (smokeClockRef.current + puff.phase) % 1;
          mesh.position.set(
            puff.offsetX + Math.sin(p * Math.PI * 2 + idx) * 0.18,
            p * 3.1,
            Math.cos(p * Math.PI * 2) * 0.14
          );
          const s = 0.65 + p * 1.15;
          mesh.scale.setScalar(s);
        });
      }
    }

    // Monitor rolling FPS during cutscene so slow GPUs can drop shadows cleanly
    if (!lowFpsReportedRef.current && delta > 0 && delta < 0.5) {
      fpsFramesRef.current += 1;
      fpsAccumRef.current += delta;
      if (fpsAccumRef.current >= 1.5) {
        const avgFps = fpsFramesRef.current / fpsAccumRef.current;
        if (avgFps < CUTSCENE_SETTINGS.lowFpsThreshold) {
          lowFpsReportedRef.current = true;
          onLowFpsDetected?.();
        }
        fpsFramesRef.current = 0;
        fpsAccumRef.current = 0;
      }
    }
  });

  return (
    <group>
      <group ref={trainGroupRef} visible={false} position={[-60, 0.24, -61.5]}>
        <VehicleTrain quality={quality} isNight={isNight} />
      </group>

      <group ref={travelerGroupRef} visible={false} position={[3.5, 0.08, -51.8]}>
        <CharacterLowPoly
          gender="laki-laki"
          skinColor="#D2996C"
          hairColor="#1E1B18"
          shirtColor="#2563EB"
          pantsColor="#334155"
          hairStyle="spiky"
          outfitPreset="kasual"
          hasBackpack
          anim={travelerAnim}
          castShadow={quality !== 'low'}
        />
      </group>

      {/* Kepulan asap hangat di atas cerobong dapur Warung Teh Neng (-30, -22) */}
      <group ref={smokeGroupRef} visible={false} position={[-28.2, 4.1, -22.2]}>
        {SMOKE_PUFFS.map((puff, idx) => (
          <mesh
            key={idx}
            ref={(el) => {
              smokePuffRefs.current[idx] = el;
            }}
            material={SMOKE_MAT}
            position={[puff.offsetX, idx * 0.9, 0]}
          >
            <icosahedronGeometry args={[puff.radius, 0]} />
          </mesh>
        ))}
      </group>
    </group>
  );
};

export default CutsceneDirector3D;
