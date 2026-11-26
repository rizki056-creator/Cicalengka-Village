import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { CharacterNpcVariants } from './assets/CharacterNpcVariants';
import { FloatingTag } from '../components/FloatingTag';
import {
  computeClientNpcPose,
  DEFAULT_NPCS_CONFIG,
  formatNpcActivityLabel,
  getVisibleDeterministicNpcs,
  type ClientDeterministicNpcPose,
  type ClientLawAlert,
  type NpcDefinition,
} from '../firebase/npcDeterminism';
import type { GraphicsQuality, ZoneId } from '../types/game';
import { buildNpcSensors } from './interactions/sensorBuilders';
import type { DynamicSensorSources } from './interactions/sensorTypes';
import { PERFORMANCE_THRESHOLDS, QUALITY_PRESETS } from './performanceConfig';

export interface NpcWorldPositionEntry {
  npcId: string;
  name: string;
  x: number;
  z: number;
}

interface DeterministicNpcActorProps {
  def: NpcDefinition;
  initialPose: ClientDeterministicNpcPose;
  serverOffsetMs: number;
  playerPosRef: React.MutableRefObject<THREE.Vector3>;
  activeAlerts?: ClientLawAlert[];
  isNearestTalkable: boolean;
  allowFloatingTagSlot: boolean;
  floatingTagRadiusMeters: number;
  floatingTagHysteresisMeters: number;
  midLodTickIntervalSec: number;
  castShadow: boolean;
  npcWorldPosMapRef?: React.MutableRefObject<Record<string, NpcWorldPositionEntry>>;
  knockedNpcUntilRef?: React.MutableRefObject<Record<string, number>>;
  activeChatBubble?: string | null;
  isDialogActive?: boolean;
}

const DeterministicNpcActor: React.FC<DeterministicNpcActorProps> = React.memo(({
  def,
  initialPose,
  serverOffsetMs,
  playerPosRef,
  activeAlerts,
  isNearestTalkable,
  allowFloatingTagSlot,
  floatingTagRadiusMeters,
  floatingTagHysteresisMeters,
  midLodTickIntervalSec,
  castShadow,
  npcWorldPosMapRef,
  knockedNpcUntilRef,
  activeChatBubble = null,
  isDialogActive = false,
}) => {
  const groupRef = useRef<THREE.Group>(null);
  const [anim, setAnim] = useState<'walk' | 'idle'>(initialPose.anim);
  const [isDizzy, setIsDizzy] = useState(false);
  const [withinTagRadius, setWithinTagRadius] = useState(
    () => initialPose.distanceToPlayer <= floatingTagRadiusMeters
  );
  const animRef = useRef<'walk' | 'idle'>(initialPose.anim);
  const isDizzyRef = useRef(false);
  const withinTagRadiusRef = useRef(initialPose.distanceToPlayer <= floatingTagRadiusMeters);
  const knockedFreezeRef = useRef<{ x: number; z: number; rotY: number } | null>(null);
  const lastAnimCheckRef = useRef(0);
  const lastPoseEvalRef = useRef(-1);
  const tagCheckFrameRef = useRef(Math.abs(def.id.charCodeAt(0) || 0));
  const lodRadius = DEFAULT_NPCS_CONFIG.lodActiveRadiusMeters ?? 45;
  const isPolice = def.role === 'polisi_patroli' || def.role === 'polisi_atasan';

  useFrame(({ clock }) => {
    const nowWall = Date.now();
    const knockedUntil = knockedNpcUntilRef?.current[def.id] ?? 0;
    const currentlyKnocked = knockedUntil > nowWall;

    if (currentlyKnocked !== isDizzyRef.current) {
      isDizzyRef.current = currentlyKnocked;
      setIsDizzy(currentlyKnocked);
      if (!currentlyKnocked) {
        knockedFreezeRef.current = null;
      }
    }

    if (currentlyKnocked) {
      if (!knockedFreezeRef.current && groupRef.current) {
        knockedFreezeRef.current = {
          x: groupRef.current.position.x,
          z: groupRef.current.position.z,
          rotY: groupRef.current.rotation.y,
        };
      }
      const freeze = knockedFreezeRef.current;
      if (groupRef.current && freeze) {
        groupRef.current.position.set(freeze.x, 0.24, freeze.z);
        groupRef.current.rotation.set(0, freeze.rotY, Math.PI * 0.36);
      }
      if (animRef.current !== 'idle') {
        animRef.current = 'idle';
        setAnim('idle');
      }
      return;
    }

    const isConversing = isDialogActive || Boolean(activeChatBubble);
    if (isConversing && groupRef.current) {
      const dxToPlayer = playerPosRef.current.x - groupRef.current.position.x;
      const dzToPlayer = playerPosRef.current.z - groupRef.current.position.z;
      if (Math.hypot(dxToPlayer, dzToPlayer) > 0.05) {
        groupRef.current.rotation.set(0, Math.atan2(dxToPlayer, dzToPlayer), 0);
      }
      if (animRef.current !== 'idle') {
        animRef.current = 'idle';
        setAnim('idle');
      }
      if (npcWorldPosMapRef) {
        npcWorldPosMapRef.current[def.id] = {
          npcId: def.id,
          name: def.name,
          x: groupRef.current.position.x,
          z: groupRef.current.position.z,
        };
      }
      if (!withinTagRadiusRef.current) {
        withinTagRadiusRef.current = true;
        setWithinTagRadius(true);
      }
      return;
    }

    if (
      initialPose.lodTier === 'mid' &&
      lastPoseEvalRef.current >= 0 &&
      clock.elapsedTime - lastPoseEvalRef.current < midLodTickIntervalSec
    ) {
      return;
    }
    lastPoseEvalRef.current = clock.elapsedTime;

    const serverNowMs = nowWall + serverOffsetMs;
    const pose = computeClientNpcPose(
      def,
      serverNowMs,
      { x: playerPosRef.current.x, z: playerPosRef.current.z },
      lodRadius,
      activeAlerts
    );

    if (groupRef.current) {
      groupRef.current.position.set(pose.x, 0, pose.z);
      groupRef.current.rotation.set(0, pose.rotY, 0);
    }

    if (npcWorldPosMapRef) {
      const entry = npcWorldPosMapRef.current[def.id];
      if (entry) {
        entry.x = pose.x;
        entry.z = pose.z;
      } else {
        npcWorldPosMapRef.current[def.id] = {
          npcId: def.id,
          name: def.name,
          x: pose.x,
          z: pose.z,
        };
      }
    }

    tagCheckFrameRef.current = (tagCheckFrameRef.current + 1) % PERFORMANCE_THRESHOLDS.distanceLodSkipFrames;
    if (tagCheckFrameRef.current === 0) {
      const threshold = withinTagRadiusRef.current
        ? floatingTagRadiusMeters + floatingTagHysteresisMeters
        : floatingTagRadiusMeters;
      const nextInRadius = pose.distanceToPlayer <= threshold;
      if (nextInRadius !== withinTagRadiusRef.current) {
        withinTagRadiusRef.current = nextInRadius;
        setWithinTagRadius(nextInRadius);
      }
    }

    if (clock.elapsedTime - lastAnimCheckRef.current > 0.3) {
      lastAnimCheckRef.current = clock.elapsedTime;
      if (pose.anim !== animRef.current) {
        animRef.current = pose.anim;
        setAnim(pose.anim);
      }
    }
  });

  const bubble = isDizzy
    ? 'Aduh, kaget! Pusing sebentar...'
    : activeChatBubble
      ? activeChatBubble
      : initialPose.respondingAlertId
        ? 'Patroli: Menuju TKP!'
        : isNearestTalkable
          ? formatNpcActivityLabel(initialPose.activity)
          : null;

  const showFloatingTag =
    isDizzy ||
    Boolean(activeChatBubble) ||
    isDialogActive ||
    isNearestTalkable ||
    Boolean(initialPose.respondingAlertId) ||
    (allowFloatingTagSlot && withinTagRadius);

  return (
    <group ref={groupRef} position={[initialPose.x, 0, initialPose.z]} rotation={[0, initialPose.rotY, 0]}>
      <CharacterNpcVariants
        npcId={def.id}
        role={def.role}
        gender={def.gender}
        skinColor={def.appearance.skinColor}
        hairColor={def.appearance.hairColor}
        shirtColor={def.appearance.shirtColor}
        pantsColor={def.appearance.pantsColor}
        anim={anim}
        castShadow={castShadow && initialPose.lodTier === 'near'}
        isPoliceAlert={isPolice && Boolean(initialPose.respondingAlertId)}
      />

      {/* Ring Penanda NPC Siap Diajak Bicara / Sedang Mengobrol */}
      {(isNearestTalkable || Boolean(activeChatBubble)) && !isDizzy && (
        <mesh position={[0, 0.06, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.55, 0.72, 20]} />
          <meshStandardMaterial
            color="#38bdf8"
            emissive="#0ea5e9"
            emissiveIntensity={1.0}
            transparent
            opacity={0.85}
          />
        </mesh>
      )}

      <FloatingTag name={def.name} chatBubble={bubble} visible={showFloatingTag} />
    </group>
  );
});

interface NpcCrowdProps {
  zone: ZoneId;
  serverOffsetMs: number;
  quality: GraphicsQuality;
  playerPosRef: React.MutableRefObject<THREE.Vector3>;
  activeAlerts?: ClientLawAlert[];
  onNearestNpcChange?: (npc: ClientDeterministicNpcPose | null) => void;
  dynamicSensorSourcesRef?: React.MutableRefObject<DynamicSensorSources>;
  npcWorldPosMapRef?: React.MutableRefObject<Record<string, NpcWorldPositionEntry>>;
  knockedNpcUntilRef?: React.MutableRefObject<Record<string, number>>;
  npcBubbles?: Record<string, string>;
  activeDialogNpcId?: string | null;
}

/**
 * NPC Fase 6 Deterministik & LOD-aware (tanpa menulis posisi NPC ke database).
 * Jadwal harian, waypoint patroli polisi, respons alert kejahatan, dan batas render per-kualitas.
 */
export const NpcCrowd: React.FC<NpcCrowdProps> = React.memo(({
  zone,
  serverOffsetMs,
  quality,
  playerPosRef,
  activeAlerts,
  onNearestNpcChange,
  dynamicSensorSourcesRef,
  npcWorldPosMapRef,
  knockedNpcUntilRef,
  npcBubbles = {},
  activeDialogNpcId = null,
}) => {
  const perf = QUALITY_PRESETS[quality];
  const shadows = perf.shadowsEnabled;
  const defById = useMemo(() => {
    const map = new Map<string, NpcDefinition>();
    for (const def of DEFAULT_NPCS_CONFIG.npcs) {
      map.set(def.id, def);
    }
    return map;
  }, []);

  const [visiblePoses, setVisiblePoses] = useState<ClientDeterministicNpcPose[]>([]);
  const [nearestId, setNearestId] = useState<string | null>(null);
  const lastListSigRef = useRef('');
  const lastNearestKeyRef = useRef('');
  const lastScanTimeRef = useRef(-10);
  const npcBubblesRef = useRef(npcBubbles);
  npcBubblesRef.current = npcBubbles;

  useEffect(() => {
    lastListSigRef.current = '';
    lastNearestKeyRef.current = '';
    lastScanTimeRef.current = -10;
    if (npcWorldPosMapRef) {
      npcWorldPosMapRef.current = {};
    }
    return () => {
      if (dynamicSensorSourcesRef) {
        dynamicSensorSourcesRef.current.npcs = [];
      }
    };
  }, [dynamicSensorSourcesRef, npcWorldPosMapRef, zone]);

  useFrame(({ clock }) => {
    if (clock.elapsedTime - lastScanTimeRef.current < 0.2) return;
    lastScanTimeRef.current = clock.elapsedTime;

    const px = playerPosRef.current.x;
    const pz = playerPosRef.current.z;
    const serverNowMs = Date.now() + serverOffsetMs;
    const { visibleNpcs, nearestTalkableNpc } = getVisibleDeterministicNpcs({
      serverNowMs,
      playerPos: { x: px, z: pz },
      quality,
      zone,
      activeAlerts,
    });

    const activeBubbleIds = Object.keys(npcBubblesRef.current);
    if (activeBubbleIds.length > 0) {
      const presentIds = new Set(visibleNpcs.map((n) => n.npcId));
      for (const bId of activeBubbleIds) {
        if (presentIds.has(bId)) continue;
        const bDef = defById.get(bId);
        if (!bDef || (bDef.zone || 'cicalengka') !== zone) continue;
        const bPose = computeClientNpcPose(
          bDef,
          serverNowMs,
          { x: px, z: pz },
          DEFAULT_NPCS_CONFIG.lodActiveRadiusMeters ?? 62,
          activeAlerts
        );
        if (bPose.distanceToPlayer <= 24) {
          visibleNpcs.push(bPose);
          presentIds.add(bId);
        }
      }
    }

    if (dynamicSensorSourcesRef) {
      const nowWall = Date.now();
      const awakeNear = visibleNpcs.filter((n) => {
        const knockedUntil = knockedNpcUntilRef?.current[n.npcId] ?? 0;
        return knockedUntil <= nowWall && n.distanceToPlayer <= 5.0;
      });
      dynamicSensorSourcesRef.current.npcs = buildNpcSensors(awakeNear);
    }

    if (npcWorldPosMapRef) {
      const activeIds = new Set(visibleNpcs.map((n) => n.npcId));
      for (const k of Object.keys(npcWorldPosMapRef.current)) {
        if (!activeIds.has(k)) {
          delete npcWorldPosMapRef.current[k];
        }
      }
    }

    const sig = visibleNpcs
      .map((n) => `${n.npcId}:${n.lodTier}:${n.respondingAlertId || ''}:${n.activity}`)
      .join('|');
    if (sig !== lastListSigRef.current) {
      lastListSigRef.current = sig;
      setVisiblePoses(visibleNpcs);
    }

    const nextNearestKey = nearestTalkableNpc
      ? `${nearestTalkableNpc.npcId}:${nearestTalkableNpc.activity}`
      : 'none';
    if (nextNearestKey !== lastNearestKeyRef.current) {
      lastNearestKeyRef.current = nextNearestKey;
      setNearestId(nearestTalkableNpc?.npcId ?? null);
      onNearestNpcChange?.(nearestTalkableNpc);
    }
  });

  return (
    <group>
      {visiblePoses.map((pose, idx) => {
        const def = defById.get(pose.npcId);
        if (!def) return null;
        return (
          <DeterministicNpcActor
            key={pose.npcId}
            def={def}
            initialPose={pose}
            serverOffsetMs={serverOffsetMs}
            playerPosRef={playerPosRef}
            activeAlerts={activeAlerts}
            isNearestTalkable={nearestId === pose.npcId}
            allowFloatingTagSlot={idx < perf.maxFloatingTags}
            floatingTagRadiusMeters={perf.floatingTagRadiusMeters}
            floatingTagHysteresisMeters={perf.floatingTagHysteresisMeters}
            midLodTickIntervalSec={perf.npcMidLodTickIntervalSec}
            castShadow={shadows}
            npcWorldPosMapRef={npcWorldPosMapRef}
            knockedNpcUntilRef={knockedNpcUntilRef}
            activeChatBubble={npcBubbles[pose.npcId] ?? null}
            isDialogActive={activeDialogNpcId === pose.npcId}
          />
        );
      })}
    </group>
  );
});
