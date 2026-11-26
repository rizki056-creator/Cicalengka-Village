import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { AvatarMesh } from '../../components/AvatarMesh';
import { FloatingTag } from '../../components/FloatingTag';
import type { WorkBossNpcState, WorkNpcAgentState } from './workTypes';

interface WorkQueueNpcs3DProps {
  boss: WorkBossNpcState | null;
  queueNpcs: WorkNpcAgentState[];
  showBoss?: boolean;
  castShadow?: boolean;
}

const WorkQueueNpcActor: React.FC<{
  npc: WorkNpcAgentState;
  castShadow: boolean;
}> = React.memo(({ npc, castShadow }) => {
  const groupRef = useRef<THREE.Group>(null);
  const posRef = useRef(new THREE.Vector3(npc.x, npc.y, npc.z));
  const rotRef = useRef(npc.rotY);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.1);
    const factor = 1 - Math.exp(-8 * dt);
    posRef.current.x = THREE.MathUtils.lerp(posRef.current.x, npc.x, factor);
    posRef.current.y = THREE.MathUtils.lerp(posRef.current.y, npc.y, factor);
    posRef.current.z = THREE.MathUtils.lerp(posRef.current.z, npc.z, factor);

    let rotDiff = npc.rotY - rotRef.current;
    while (rotDiff > Math.PI) rotDiff -= Math.PI * 2;
    while (rotDiff < -Math.PI) rotDiff += Math.PI * 2;
    rotRef.current += rotDiff * factor;

    if (groupRef.current) {
      groupRef.current.position.copy(posRef.current);
      groupRef.current.rotation.y = rotRef.current;
    }
  });

  const isMovingToSlot = useMemo(() => npc.status === 'entering' || npc.status === 'leaving_happy', [npc.status]);

  return (
    <group ref={groupRef} position={[npc.x, npc.y, npc.z]} rotation={[0, npc.rotY, 0]}>
      <AvatarMesh
        uid={npc.id}
        gender={npc.gender}
        skinColor={npc.skinColor}
        hairColor={npc.hairColor}
        shirtColor={npc.shirtColor}
        pantsColor={npc.pantsColor}
        hairStyle={npc.hairStyle}
        outfitPreset={npc.outfitPreset}
        heldProp={npc.heldProp}
        anim={isMovingToSlot ? 'walk' : npc.anim}
        castShadow={castShadow}
      />
      <FloatingTag
        name={`${npc.name}`}
        chatBubble={npc.bubbleText}
        visible={Boolean(npc.bubbleText) || npc.queueIndex === 0}
      />
    </group>
  );
});

export const WorkQueueNpcs3D: React.FC<WorkQueueNpcs3DProps> = React.memo(({
  boss,
  queueNpcs,
  showBoss = true,
  castShadow = true,
}) => {
  return (
    <group>
      {showBoss && boss && (
        <group position={[boss.x, boss.y, boss.z]} rotation={[0, boss.rotY, 0]}>
          <AvatarMesh
            uid={boss.id}
            gender={boss.gender}
            skinColor={boss.skinColor}
            hairColor={boss.hairColor}
            shirtColor={boss.shirtColor}
            pantsColor={boss.pantsColor}
            outfitPreset={boss.outfitPreset}
            anim="idle"
            castShadow={castShadow}
          />
          <FloatingTag name={boss.name} chatBubble={boss.bubbleText} visible />
        </group>
      )}
      {queueNpcs.map((npc) => (
        <WorkQueueNpcActor key={npc.unitKey} npc={npc} castShadow={castShadow} />
      ))}
    </group>
  );
});
