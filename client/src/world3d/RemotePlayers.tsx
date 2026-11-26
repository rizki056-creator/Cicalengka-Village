import React, { useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { AvatarMesh } from '../components/AvatarMesh';
import { FloatingTag } from '../components/FloatingTag';
import type { GraphicsQuality, RTDBPlayer } from '../types/game';
import { PERFORMANCE_THRESHOLDS, QUALITY_PRESETS } from './performanceConfig';

interface RemotePlayerItemProps {
  player: RTDBPlayer;
  chatBubble?: string | null;
  castShadow?: boolean;
  playerPosRef?: React.MutableRefObject<THREE.Vector3>;
  floatingTagRadiusMeters: number;
  floatingTagHysteresisMeters: number;
}

const RemotePlayerAvatar: React.FC<RemotePlayerItemProps> = React.memo(({
  player,
  chatBubble,
  castShadow = true,
  playerPosRef,
  floatingTagRadiusMeters,
  floatingTagHysteresisMeters,
}) => {
  const groupRef = useRef<THREE.Group>(null);
  const currentPos = useRef(new THREE.Vector3(player.x, player.y, player.z));
  const currentRot = useRef(player.rotY);
  const [showTag, setShowTag] = useState(true);
  const showTagRef = useRef(true);
  const frameCounterRef = useRef(Math.abs(player.uid.charCodeAt(0) || 0));

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.1);
    const factor = 1 - Math.exp(-12 * dt);

    currentPos.current.x = THREE.MathUtils.lerp(currentPos.current.x, player.x, factor);
    currentPos.current.y = THREE.MathUtils.lerp(currentPos.current.y, player.y, factor);
    currentPos.current.z = THREE.MathUtils.lerp(currentPos.current.z, player.z, factor);

    let rotDiff = player.rotY - currentRot.current;
    while (rotDiff > Math.PI) rotDiff -= Math.PI * 2;
    while (rotDiff < -Math.PI) rotDiff += Math.PI * 2;
    currentRot.current += rotDiff * factor;

    if (groupRef.current) {
      groupRef.current.position.copy(currentPos.current);
      groupRef.current.rotation.y = currentRot.current;
    }

    if (playerPosRef) {
      frameCounterRef.current = (frameCounterRef.current + 1) % PERFORMANCE_THRESHOLDS.distanceLodSkipFrames;
      if (frameCounterRef.current === 0) {
        const dx = currentPos.current.x - playerPosRef.current.x;
        const dz = currentPos.current.z - playerPosRef.current.z;
        const limit = showTagRef.current
          ? floatingTagRadiusMeters + floatingTagHysteresisMeters
          : floatingTagRadiusMeters;
        const nextShow = dx * dx + dz * dz <= limit * limit;
        if (nextShow !== showTagRef.current) {
          showTagRef.current = nextShow;
          setShowTag(nextShow);
        }
      }
    }
  });

  return (
    <group ref={groupRef} position={[player.x, player.y, player.z]}>
      <AvatarMesh
        gender={player.gender}
        skinColor={player.skinColor}
        hairColor={player.hairColor}
        shirtColor={player.shirtColor}
        pantsColor={player.pantsColor}
        anim={player.anim}
        castShadow={castShadow}
      />
      <FloatingTag
        name={player.name}
        chatBubble={chatBubble}
        visible={showTag || Boolean(chatBubble)}
      />
    </group>
  );
});

interface RemotePlayersProps {
  players: RTDBPlayer[];
  localBubbles: Record<string, string>;
  hiddenUids?: Set<string>;
  castShadow?: boolean;
  playerPosRef?: React.MutableRefObject<THREE.Vector3>;
  quality?: GraphicsQuality;
}

export const RemotePlayers: React.FC<RemotePlayersProps> = React.memo(({
  players,
  localBubbles,
  hiddenUids,
  castShadow = true,
  playerPosRef,
  quality = 'medium',
}) => {
  const perf = QUALITY_PRESETS[quality];

  return (
    <group>
      {players
        .filter((p) => !hiddenUids?.has(p.uid))
        .map((p) => (
          <RemotePlayerAvatar
            key={p.uid}
            player={p}
            chatBubble={localBubbles[p.uid]}
            castShadow={castShadow}
            playerPosRef={playerPosRef}
            floatingTagRadiusMeters={perf.floatingTagRadiusMeters}
            floatingTagHysteresisMeters={perf.floatingTagHysteresisMeters}
          />
        ))}
    </group>
  );
});
